import SwiftUI
import EventKit
import LocalAuthentication
import UIKit

struct Choice: Identifiable {
    let id: String
    let name: String
    let source: String
}
struct Item: Identifiable {
    let id: String
    let title: String
    let source: String
    let start: Date
    let allDay: Bool
}
@MainActor final class CalendarModel: ObservableObject {
    private let store = EKEventStore()
    private let prefs = UserDefaults.standard
    @Published private(set) var enabled = false
    @Published private(set) var selected = Set<String>()
    @Published private(set) var choices: [Choice] = []
    @Published private(set) var items: [Item] = []
    @Published private(set) var status = "Unlock to see your day."
    @Published private(set) var unlocked = false
    init() {
        enabled = prefs.bool(forKey: "calendar.enabled")
        selected = Set(prefs.stringArray(forKey: "calendar.selected") ?? [])
    }
    func unlock() async {
        do { unlocked = try await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Open your private TruDaze calendar.") }
        catch { unlocked = false }
        refresh()
    }
    func hide() { unlocked = false; refresh() }
    func setEnabled(_ on: Bool) { enabled = on; prefs.set(on, forKey: "calendar.enabled"); refresh() }
    func requestAccess() async {
        guard unlocked, enabled else { return }
        do { _ = try await store.requestFullAccessToEvents() } catch {}
        refresh()
    }
    func choose(_ id: String, _ on: Bool) {
        if on { selected.insert(id) } else { selected.remove(id) }
        prefs.set(selected.sorted(), forKey: "calendar.selected"); refresh()
    }
    func refresh() {
        choices = []; items = []
        guard unlocked else { status = "Unlock to see your day."; return }
        guard enabled else { status = "Calendar is off."; return }
        guard EKEventStore.authorizationStatus(for: .event) == .fullAccess else {
            status = "Calendar permission required."; return
        }
        let available = store.calendars(for: .event)
        choices = available.map { Choice(id: $0.calendarIdentifier, name: $0.title, source: $0.source.title) }
            .sorted { ($0.source, $0.name) < ($1.source, $1.name) }
        let chosen = available.filter { selected.contains($0.calendarIdentifier) }
        guard !chosen.isEmpty else { status = "Choose the calendars you want."; return }
        let day = Calendar.current.startOfDay(for: Date())
        guard let end = Calendar.current.date(byAdding: .day, value: 1, to: day) else { return }
        items = store.events(matching: store.predicateForEvents(withStart: day, end: end, calendars: chosen))
            .filter { $0.status != .canceled && $0.startDate < end && $0.endDate >= day }
            .map { Item(id: ($0.eventIdentifier ?? $0.calendarItemIdentifier) + "|" + String($0.startDate.timeIntervalSince1970), title: $0.title ?? "Untitled event", source: $0.calendar.source.title + " · " + $0.calendar.title, start: $0.startDate, allDay: $0.isAllDay) }
            .sorted { if $0.allDay != $1.allDay { return $0.allDay }; return $0.start < $1.start }
        status = items.isEmpty ? "No events today in selected calendars." : "Today’s calendar"
    }
}
@main struct TruDazeCalendarApp: App {
    @StateObject private var model = CalendarModel()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List {
                    Section("4PE Owner Control") {
                        if !model.unlocked { Button("Unlock TruDaze") { Task { await model.unlock() } } }
                        else {
                            Toggle("Calendar ON / OFF", isOn: Binding(get: { model.enabled }, set: model.setEnabled))
                            if model.enabled {
                                Button("Enable device calendar access") { Task { await model.requestAccess() } }
                                Button("Permission settings") { if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) } }
                                Button("Refresh") { model.refresh() }
                            }
                        }
                    }
                    Section("My calendars") {
                        ForEach(model.choices) { c in
                            Toggle(isOn: Binding(get: { model.selected.contains(c.id) }, set: { model.choose(c.id, $0) })) {
                                VStack(alignment: .leading) { Text(c.name); Text(c.source).font(.caption) }
                            }
                        }
                    }
                    Section("Today") {
                        Text(model.status)
                        ForEach(model.items) { e in
                            VStack(alignment: .leading) {
                                Text(e.allDay ? "All day" : e.start.formatted(date: .omitted, time: .shortened)).font(.caption)
                                Text(e.title).font(.headline)
                                Text(e.source).font(.caption)
                            }
                        }
                    }
                }.navigationTitle("TruDaze")
            }.privacySensitive().onChange(of: phase) { _, new in
                if new == .background { model.hide() }
                if new == .active { model.refresh() }
            }.onReceive(NotificationCenter.default.publisher(for: .EKEventStoreChanged)) { _ in model.refresh() }
        }
    }
}
