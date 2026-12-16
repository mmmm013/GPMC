package com.gpex.trudaze.calendarproof;
import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Instances;
import android.provider.CalendarContract.Events;
import android.provider.Settings;
import android.view.WindowManager;
import android.widget.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private SharedPreferences prefs;
    private LinearLayout root;
    private boolean unlocked=false, active=false;
    private volatile int generation=0;
    private static final int ACCESS=1, UNLOCK=2;
    private record Choice(String id,String name,String source){}
    private record Item(long start,boolean allDay,String title,String source){}
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        prefs=getSharedPreferences("owner_choices",MODE_PRIVATE);
        ScrollView s=new ScrollView(this);
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        int p=(int)(20*getResources().getDisplayMetrics().density);
        root.setPadding(p,p,p,p);s.addView(root);setContentView(s);
    }
    @Override protected void onResume(){super.onResume();active=true;refresh();}
    @Override protected void onStop(){active=false;unlocked=false;generation++;root.removeAllViews();super.onStop();}
    @Override protected void onDestroy(){generation++;worker.shutdownNow();super.onDestroy();}
    private boolean enabled(){return prefs.getBoolean("enabled",false);}
    private boolean permitted(){return checkSelfPermission(Manifest.permission.READ_CALENDAR)==PackageManager.PERMISSION_GRANTED;}
    private Set<String> selected(){return new HashSet<>(prefs.getStringSet("selected",Collections.emptySet()));}
    private void label(String text,int size){TextView v=new TextView(this);v.setText(text);v.setTextSize(size);v.setPadding(0,10,0,10);root.addView(v);}
    private void button(String text,Runnable action){Button b=new Button(this);b.setText(text);b.setOnClickListener(v->action.run());root.addView(b);}
    private void unlock(){
        KeyguardManager k=getSystemService(KeyguardManager.class);
        Intent i=k.createConfirmDeviceCredentialIntent("TruDaze","Unlock your private calendar");
        if(i==null){label("Set a device screen lock first.",16);return;}startActivityForResult(i,UNLOCK);
    }
    @Override protected void onActivityResult(int r,int c,Intent d){super.onActivityResult(r,c,d);if(r==UNLOCK){unlocked=c==RESULT_OK;refresh();}}
    @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(r==ACCESS)refresh();}
    private void refresh(){
        final int ticket=++generation;
        if(!active)return;
        root.removeAllViews();label("TruDaze",30);label("4PE Owner Control",22);
        if(!unlocked){button("Unlock TruDaze",this::unlock);return;}
        Switch master=new Switch(this);master.setText("Calendar ON / OFF");master.setChecked(enabled());master.setOnCheckedChangeListener((v,on)->{prefs.edit().putBoolean("enabled",on).apply();refresh();});root.addView(master);
        if(!enabled()){label("Calendar is off.",18);return;}
        if(!permitted()){
            label("Calendar permission required.",18);
            button("Enable device calendar access",()->requestPermissions(new String[]{Manifest.permission.READ_CALENDAR},ACCESS));
            button("Permission settings",()->startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()))));
            return;
        }
        button("Refresh",this::refresh);label("Reading chosen device calendars…",16);
        final Set<String> chosen=selected();
        worker.execute(()->{
            List<Choice> choices=new ArrayList<>();List<Item> items=new ArrayList<>();String error=null;
            try{
                if(ticket!=generation||!enabled()||!permitted())return;
                try(Cursor c=getContentResolver().query(Calendars.CONTENT_URI,new String[]{Calendars._ID,Calendars.CALENDAR_DISPLAY_NAME,Calendars.ACCOUNT_NAME},Calendars.VISIBLE+"=1",null,null)){
                    if(c==null)throw new IllegalStateException();
                    while(c.moveToNext())choices.add(new Choice(c.getString(0),c.getString(1),c.getString(2)));
                }
                Map<String,Choice> allowed=new HashMap<>();for(Choice c:choices)if(chosen.contains(c.id()))allowed.put(c.id(),c);
                if(!allowed.isEmpty()&&ticket==generation&&enabled()&&permitted()){
                    ZoneId zone=ZoneId.systemDefault();LocalDate day=LocalDate.now(zone);
                    long start=day.atStartOfDay(zone).toInstant().toEpochMilli(),end=day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
                    long utcStart=day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),utcEnd=day.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
                    Uri.Builder u=Instances.CONTENT_URI.buildUpon();ContentUris.appendId(u,Math.min(start,utcStart));ContentUris.appendId(u,Math.max(end,utcEnd));
                    String where=Instances.CALENDAR_ID+" IN ("+String.join(",",Collections.nCopies(allowed.size(),"?"))+") AND ("+Events.STATUS+" IS NULL OR "+Events.STATUS+" != "+Events.STATUS_CANCELED+")";
                    try(Cursor c=getContentResolver().query(u.build(),new String[]{Instances.CALENDAR_ID,Instances.TITLE,Instances.BEGIN,Instances.END,Instances.ALL_DAY},where,allowed.keySet().toArray(new String[0]),null)){
                        if(c==null)throw new IllegalStateException();
                        while(c.moveToNext()){
                            if(ticket!=generation)return;
                            Choice source=allowed.get(c.getString(0));if(source==null)continue;
                            long a=c.getLong(2),b=c.getLong(3);boolean all=c.getInt(4)==1;
                            if(a<(all?utcEnd:end)&&b>(all?utcStart:start))items.add(new Item(a,all,c.getString(1),source.source()+" · "+source.name()));
                        }
                    }
                }
                items.sort(Comparator.comparing(Item::allDay).reversed().thenComparingLong(Item::start));
            }catch(RuntimeException e){error="Calendar could not be read. Check permission and try again.";}
            final String failure=error;
            runOnUiThread(()->{
                if(ticket!=generation||!active||!unlocked||!enabled()||!permitted())return;
                root.removeViewAt(root.getChildCount()-1);
                if(failure!=null){label(failure,18);return;}
                label("My calendars",22);
                for(Choice c:choices){Switch sw=new Switch(this);sw.setText(c.name()+" — "+c.source());sw.setChecked(chosen.contains(c.id()));sw.setOnCheckedChangeListener((v,on)->{Set<String> ids=selected();if(on)ids.add(c.id());else ids.remove(c.id());prefs.edit().putStringSet("selected",ids).apply();refresh();});root.addView(sw);}
                label("Today",22);
                if(items.isEmpty())label(chosen.isEmpty()?"Choose the calendars you want.":"No events today in selected device calendars.",18);
                for(Item it:items){String time=it.allDay()?"All day":DateTimeFormatter.ofPattern("h:mm a").format(Instant.ofEpochMilli(it.start()).atZone(ZoneId.systemDefault()));label(time+"  "+(it.title()==null?"Untitled event":it.title())+"\n"+it.source(),18);}
            });
        });
    }
}
