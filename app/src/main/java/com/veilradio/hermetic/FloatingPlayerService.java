package com.veilradio.hermetic;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.*;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.media3.common.*;
import androidx.media3.session.*;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.*;
import org.json.JSONObject;

public class FloatingPlayerService extends Service {
    private static final int NOTIFICATION = 1505;
    private static volatile boolean visible;
    public static boolean isVisible(){return visible;}
    private WindowManager manager;
    private WindowManager.LayoutParams params;
    private FrameLayout frame;
    private TextView title, artist, play, repeatSignal, elapsed;
    private TraceView trace;
    private MediaController player;
    private ListenableFuture<MediaController> future;
    private Typeface titleFace, artistFace, headingFace, indexFace;
    private int ink=0xff26372d, paper=0xfff4f2e0, line=0xff808b7a, accent=0xff527664;
    private String style="strip", theme="thermal";
    private int titleInk, artistInk, indexInk;
    private boolean dark=false;
    private int overlayHeight=114;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private final Runnable update=new Runnable(){
        public void run(){
            if(!Settings.canDrawOverlays(FloatingPlayerService.this)){stopSelf();return;}
            updatePlayer();
            timer.postDelayed(this,500);
        }
    };
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(!Settings.canDrawOverlays(this)){stopSelf();return START_NOT_STICKY;}
        if(intent==null){stopSelf();return START_NOT_STICKY;}
        if("close".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
        try{
            showNotification();
            if(frame!=null)return START_NOT_STICKY;
            manager=(WindowManager)getSystemService(WINDOW_SERVICE);
            JSONObject config;
            try { config=new JSONObject(intent.getStringExtra("config")); } catch(Exception e){config=new JSONObject();}
            configure(config);
            createHermeticStrip(config.optString("art","8"));
            SessionToken token=new SessionToken(this,new ComponentName(this,PlaybackService.class));
            future=new MediaController.Builder(this,token).buildAsync();
            future.addListener(()->{try{player=future.get();updatePlayer();}catch(Exception ignored){}},command->timer.post(command));
            timer.post(update);
        } catch(Exception e){
            Toast.makeText(this,"Unable to display the floating player.",Toast.LENGTH_LONG).show();
            stopSelf();
        }
        return START_NOT_STICKY;
    }
    private void showNotification(){
        NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
        String channel="veilradio-floating";
        if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(new NotificationChannel(channel,"Veilradio floating player",NotificationManager.IMPORTANCE_LOW));
        Intent expand=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent launch=PendingIntent.getActivity(this,55,expand,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent close=PendingIntent.getService(this,56,new Intent(this,FloatingPlayerService.class).setAction("close"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,channel):new Notification.Builder(this);
        Notification n=builder.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("veilradio. hermetic").setContentText("Floating player is active").setContentIntent(launch).setOngoing(true).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"Close",close).build()).build();
        if(Build.VERSION.SDK_INT>=34)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(NOTIFICATION,n);
    }
    private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private GradientDrawable plate(int fill,int stroke,float radius){
        GradientDrawable d=new GradientDrawable();d.setColor(fill);d.setCornerRadius(dp(radius));
        if(stroke!=Color.TRANSPARENT)d.setStroke(Math.max(1,dp(.6f)),stroke);return d;
    }
    private Typeface face(String file,String fallback){
        try{
            if(file!=null&&file.matches("user-font/f-[a-z0-9-]+\\.(otf|ttf)")){
                File dir=new File(getFilesDir(),"fonts"), f=new File(dir,file.substring("user-font/".length()));
                if(f.isFile()&&f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile()))return Typeface.createFromFile(f);
            }
            if(file==null||!file.matches("(?:fonts/)?[A-Za-z0-9-]+\\.(?:ttf|otf)"))file=fallback;
            return Typeface.createFromAsset(getAssets(),file);
        }catch(Exception e){try{return Typeface.createFromAsset(getAssets(),fallback);}catch(Exception ignored){return Typeface.DEFAULT;}}
    }
    private void configure(JSONObject c){
        theme=c.optString("theme","thermal");
        style=c.optString("style","strip");if(!style.equals("center")&&!style.equals("pocket"))style="strip";
        overlayHeight=style.equals("center")?151:style.equals("pocket")?122:116;
        switch(theme){
            case "terminal":dark=true;ink=0xffddf5e7;paper=0xff071e1b;line=0xff50776c;accent=0xffa0fbc1;break;
            case "tube":ink=0xff18382b;paper=0xfff6f3e2;line=0xff6d8a77;accent=0xff3d8060;break;
            case "botanical":ink=0xff353241;paper=0xfff0e8ee;line=0xffa095a7;accent=0xff726285;break;
            case "instrument":dark=true;ink=0xffe5f0e9;paper=0xff132d30;line=0xff739b9b;accent=0xffb2e8ea;break;
            case "closure":dark=true;ink=0xfffff1ed;paper=0xff413035;line=0xffa994a4;accent=0xffffd4e3;break;
            case "vitrine":dark=true;ink=0xfff6faff;paper=0xff445563;line=0xffa2b6c4;accent=0xffe7efff;break;
            case "petals":dark=true;ink=0xffffffff;paper=0xff49445a;line=0xffc9b4e5;accent=0xfff4eaff;break;
            case "phosphor":dark=true;ink=0xffc9fff0;paper=0xff061b17;line=0xff39947c;accent=0xff82ffcd;break;
            default:break;
        }
        titleInk=customInk(c.optString("titleColor"),ink);artistInk=customInk(c.optString("artistColor"),ink);indexInk=customInk(c.optString("indexColor"),ink);
        titleFace=face(c.optString("titleFont"),"fonts/Veilwriter-Faded.ttf");
        artistFace=face(c.optString("artistFont"),"fonts/Veilwriter-Dry.ttf");
        headingFace=face(c.optString("headingFont"),"fonts/Veilwriter-Dry.ttf");
        indexFace=face("fonts/Veil-Index-Regular.otf","Typewriter.otf");
    }
    private int customInk(String value,int fallback){try{return value.matches("#[0-9A-Fa-f]{6}")?Color.parseColor(value):fallback;}catch(Exception e){return fallback;}}
    private TextView text(String s,float size,Typeface font,int colour){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTypeface(font);t.setTextColor(colour);t.setGravity(Gravity.CENTER_VERTICAL);t.setSingleLine(true);t.setEllipsize(TextUtils.TruncateAt.END);t.setIncludeFontPadding(false);return t;
    }
    private TextView control(String symbol,String description,boolean primary,Runnable action){
        int fill=primary?(dark?ink:paper):Color.TRANSPARENT;
        int colour=primary?(dark?paper:ink):ink;
        TextView t=text(symbol,primary?19:15,Typeface.DEFAULT,colour);
        t.setGravity(Gravity.CENTER);t.setContentDescription(description);t.setClickable(true);
        if(primary)t.setBackground(plate(fill,line,theme.equals("botanical")||theme.equals("tube")?30:0));
        else t.setBackground(plate(Color.TRANSPARENT,Color.TRANSPARENT,0));
        t.setOnClickListener(v->action.run());return t;
    }
    private Bitmap background(String key){
        if(key==null)key="8";
        try(InputStream in=key.matches("(?:[1-9]|1[0-2]|1[679]|20)")?getAssets().open("art/"+key+".webp"):
                key.matches("u-[a-z0-9-]+\\.webp")?new FileInputStream(new File(new File(getFilesDir(),"artwork"),key)):getAssets().open("art/8.webp")){
            BitmapFactory.Options options=new BitmapFactory.Options();options.inSampleSize=2;
            return BitmapFactory.decodeStream(in,null,options);
        }catch(Exception e){return null;}
    }
    private String familyLabel(){
        switch(theme){case "terminal":return "CONSOLE / 02";case "botanical":return "ORGANZA / 04";case "tube":return "TUBE LABEL / 03";case "instrument":return "INSTRUMENT / 05";case "phosphor":return "MEMBRANE / 06";case "closure":return "CLOSURE / 07";case "vitrine":return "VITRINE / 08";case "petals":return "PETALS / 09";default:return "HYAL / 01";}
    }
    private void horizontalRule(LinearLayout column){
        View rule=new View(this);rule.setBackgroundColor(line);column.addView(rule,new LinearLayout.LayoutParams(-1,Math.max(1,dp(.6f))));
    }
    private LinearLayout trackLabel(boolean centered){
        LinearLayout info=new LinearLayout(this);info.setOrientation(LinearLayout.VERTICAL);info.setGravity(centered?Gravity.CENTER:Gravity.CENTER_VERTICAL);
        title=text("your music.",centered?24:19,titleFace,titleInk);artist=text("a personal listening archive",centered?12:11,artistFace,artistInk);
        title.setGravity(centered?Gravity.CENTER:Gravity.CENTER_VERTICAL);artist.setGravity(centered?Gravity.CENTER:Gravity.CENTER_VERTICAL);artist.setAlpha(.83f);
        if(Build.VERSION.SDK_INT>=26)title.setAutoSizeTextTypeUniformWithConfiguration(12,centered?25:20,1,android.util.TypedValue.COMPLEX_UNIT_SP);
        info.addView(title,new LinearLayout.LayoutParams(-1,0,centered?1.3f:1.15f));info.addView(artist,new LinearLayout.LayoutParams(-1,0,1));
        enableDrag(info);enableDrag(title);enableDrag(artist);return info;
    }
    private LinearLayout transport(boolean centered){
        LinearLayout row=new LinearLayout(this);row.setGravity(Gravity.CENTER);row.setOrientation(LinearLayout.HORIZONTAL);
        TextView prev=control("‹","Previous",false,()->skip(false));
        play=control("▶","Play or pause",true,()->{if(player==null||player.getMediaItemCount()==0)expand();else if(player.isPlaying())player.pause();else player.play();});
        TextView next=control("›","Next",false,()->skip(true));
        int size=centered?42:35;
        for(TextView v:new TextView[]{prev,play,next}){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(dp(v==play?size+4:size),dp(size));p.leftMargin=dp(centered?7:2);row.addView(v,p);}
        return row;
    }
    private void createHermeticStrip(String artwork){
        DisplayMetrics m=new DisplayMetrics();manager.getDefaultDisplay().getRealMetrics(m);
        int width=Math.min(dp(388),m.widthPixels-dp(16));
        int type=Build.VERSION.SDK_INT>=26?WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY:WindowManager.LayoutParams.TYPE_PHONE;
        params=new WindowManager.LayoutParams(width,dp(overlayHeight),type,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        params.gravity=Gravity.TOP|Gravity.LEFT;
        params.x=Math.max(0,Math.min(m.widthPixels-width,getSharedPreferences("floating",MODE_PRIVATE).getInt("x",dp(8))));
        params.y=Math.max(0,Math.min(m.heightPixels-dp(overlayHeight),getSharedPreferences("floating",MODE_PRIVATE).getInt("y",dp(120))));
        frame=new FrameLayout(this);frame.setBackground(plate(paper,line,2));frame.setClipToOutline(true);
        Bitmap bg=background(artwork);
        if(bg!=null){ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.CENTER_CROP);image.setImageBitmap(bg);frame.addView(image,new FrameLayout.LayoutParams(-1,-1));}
        View wash=new View(this);wash.setBackgroundColor((paper&0x00ffffff)|(dark?0xe6000000:0xe8000000));frame.addView(wash,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout column=new LinearLayout(this);column.setOrientation(LinearLayout.VERTICAL);column.setPadding(dp(10),dp(3),dp(10),dp(5));frame.addView(column,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout top=new LinearLayout(this);top.setGravity(Gravity.CENTER_VERTICAL);
        TextView label=text("VEILRADIO. / "+familyLabel(),9,headingFace,indexInk);top.addView(label,new LinearLayout.LayoutParams(0,-1,1));enableDrag(label);
        repeatSignal=text("○",12,indexFace,accent);repeatSignal.setGravity(Gravity.CENTER);repeatSignal.setContentDescription("Repeat off");repeatSignal.setOnClickListener(v->{if(player!=null)player.setRepeatMode(player.getRepeatMode()==Player.REPEAT_MODE_ONE?Player.REPEAT_MODE_ALL:Player.REPEAT_MODE_ONE);updatePlayer();});
        top.addView(repeatSignal,new LinearLayout.LayoutParams(dp(27),-1));
        TextView open=control("↗","Expand player",false,this::expand),close=control("×","Close floating player",false,this::stopSelf);
        top.addView(open,new LinearLayout.LayoutParams(dp(31),-1));top.addView(close,new LinearLayout.LayoutParams(dp(31),-1));
        column.addView(top,new LinearLayout.LayoutParams(-1,dp(28)));horizontalRule(column);
        boolean center=style.equals("center");
        LinearLayout middle=new LinearLayout(this);middle.setOrientation(center?LinearLayout.VERTICAL:LinearLayout.HORIZONTAL);middle.setGravity(Gravity.CENTER_VERTICAL);
        if(style.equals("pocket")&&bg!=null){
            ImageView crop=new ImageView(this);crop.setImageBitmap(bg);crop.setScaleType(ImageView.ScaleType.CENTER_CROP);
            crop.setBackground(plate(Color.TRANSPARENT,line,0));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(dp(45),dp(48));p.rightMargin=dp(9);middle.addView(crop,p);enableDrag(crop);
        }
        if(center){middle.addView(trackLabel(true),new LinearLayout.LayoutParams(-1,0,1));middle.addView(transport(true),new LinearLayout.LayoutParams(-1,dp(46)));}
        else{middle.addView(trackLabel(false),new LinearLayout.LayoutParams(0,-1,1));middle.addView(transport(false),new LinearLayout.LayoutParams(-2,-1));}
        column.addView(middle,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bottom=new LinearLayout(this);bottom.setGravity(Gravity.CENTER_VERTICAL);elapsed=text("00:00",9,indexFace,indexInk);
        bottom.addView(elapsed,new LinearLayout.LayoutParams(dp(44),-1));
        trace=new TraceView();bottom.addView(trace,new LinearLayout.LayoutParams(0,-1,1));
        column.addView(bottom,new LinearLayout.LayoutParams(-1,dp(14)));
        View rim=new View(this);rim.setBackground(plate(Color.TRANSPARENT,line,2));rim.setClickable(false);frame.addView(rim,new FrameLayout.LayoutParams(-1,-1));
        manager.addView(frame,params);visible=true;
    }
    private final class TraceView extends View {
        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        TraceView(){super(FloatingPlayerService.this);setContentDescription("Playback progress");}
        @Override protected void onDraw(Canvas c){
            float w=getWidth(),y=getHeight()/2f;float f=0;
            if(player!=null&&player.getDuration()>0)f=Math.max(0f,Math.min(1f,(float)player.getCurrentPosition()/player.getDuration()));
            p.setColor(line);p.setStrokeWidth(Math.max(1,dp(.5f)));c.drawLine(0,y,w,y,p);
            for(int i=0;i<20;i++){float x=i*w/20;c.drawLine(x,y,x,y+dp(i%5==0?4:2),p);}
            p.setColor(accent);p.setStrokeWidth(dp(2));c.drawLine(0,y,w*f,y,p);c.drawRect(Math.max(0,w*f-dp(2)),y-dp(3),Math.min(w,w*f+dp(2)),y+dp(3),p);
        }
    }
    private void enableDrag(View view){
        view.setOnTouchListener(new View.OnTouchListener(){
            float sx,sy;int ox,oy;
            public boolean onTouch(View v,android.view.MotionEvent e){
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:sx=e.getRawX();sy=e.getRawY();ox=params.x;oy=params.y;return true;
                    case MotionEvent.ACTION_MOVE:
                        DisplayMetrics m=new DisplayMetrics();manager.getDefaultDisplay().getRealMetrics(m);
                        params.x=Math.max(0,Math.min(m.widthPixels-params.width,ox+(int)(e.getRawX()-sx)));
                        params.y=Math.max(0,Math.min(m.heightPixels-params.height,oy+(int)(e.getRawY()-sy)));
                        if(frame!=null)manager.updateViewLayout(frame,params);return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:getSharedPreferences("floating",MODE_PRIVATE).edit().putInt("x",params.x).putInt("y",params.y).apply();return true;
                }
                return false;
            }
        });
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        if(frame==null)return;
        DisplayMetrics m=new DisplayMetrics();manager.getDefaultDisplay().getRealMetrics(m);
        params.width=Math.min(dp(388),m.widthPixels-dp(16));params.x=Math.min(params.x,m.widthPixels-params.width);params.y=Math.min(params.y,m.heightPixels-params.height);
        manager.updateViewLayout(frame,params);
    }
    private void updatePlayer(){
        if(player==null||title==null)return;
        MediaItem item=player.getCurrentMediaItem();
        if(item!=null){
            CharSequence t=item.mediaMetadata.title,a=item.mediaMetadata.artist;
            title.setText(t==null?"untitled":t.toString());artist.setText(a==null?"":a.toString());
        }else{title.setText("veilradio.");artist.setText("local player");}
        play.setText(player.isPlaying()?"Ⅱ":"▶");
        if(repeatSignal!=null){boolean on=player.getRepeatMode()==Player.REPEAT_MODE_ONE;repeatSignal.setText(on?"●":"○");repeatSignal.setContentDescription(on?"Repeat on":"Repeat off");if(on)repeatSignal.setShadowLayer(dp(5),0,0,accent);else repeatSignal.setShadowLayer(0,0,0,Color.TRANSPARENT);}
        if(elapsed!=null){long sec=Math.max(0,player.getCurrentPosition()/1000);elapsed.setText(String.format(java.util.Locale.ROOT,"%02d:%02d",sec/60,sec%60));}
        if(trace!=null)trace.invalidate();
    }
    private void skip(boolean forward){
        if(player==null||player.getMediaItemCount()==0)return;
        int target=forward?player.getNextMediaItemIndex():player.getPreviousMediaItemIndex();
        if(target<0)target=forward?0:player.getMediaItemCount()-1;
        player.seekToDefaultPosition(target);updatePlayer();
    }
    private void expand(){
        startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));stopSelf();
    }
    @Override public void onDestroy(){
        visible=false;
        timer.removeCallbacksAndMessages(null);
        if(future!=null)MediaController.releaseFuture(future);
        if(frame!=null&&manager!=null){try{manager.removeView(frame);}catch(Exception ignored){}frame=null;}
        stopForeground(true);super.onDestroy();
    }
}
