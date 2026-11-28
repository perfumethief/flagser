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

public class FloatingPlayerService extends Service {
    private static final int NOTIFICATION = 1505;
    private static volatile boolean visible;
    public static boolean isVisible(){return visible;}
    private WindowManager manager;
    private WindowManager.LayoutParams params;
    private FrameLayout frame;
    private TextView title, artist, play;
    private MediaController player;
    private ListenableFuture<MediaController> future;
    private Typeface optical, mono;
    private int ink = Color.rgb(55,47,57);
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
            optical=Typeface.createFromAsset(getAssets(),"Optical.otf");
            mono=Typeface.createFromAsset(getAssets(),"Typewriter.otf");
            String colour=intent.getStringExtra("ink");
            if("white".equals(colour))ink=Color.WHITE;else if("black".equals(colour))ink=Color.rgb(17,16,20);
            createStrip(intent.getStringExtra("art"));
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
        Notification n=builder.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("veilradio.").setContentText("Floating player is active").setContentIntent(launch).setOngoing(true).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"Close",close).build()).build();
        if(Build.VERSION.SDK_INT>=34)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(NOTIFICATION,n);
    }
    private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private GradientDrawable pill(int fill,int stroke,float radius){
        GradientDrawable d=new GradientDrawable();d.setColor(fill);d.setCornerRadius(dp(radius));d.setStroke(dp(1),stroke);return d;
    }
    private TextView text(String s,float size,Typeface font,int colour){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTypeface(font);t.setTextColor(colour);t.setGravity(Gravity.CENTER_VERTICAL);t.setSingleLine(true);t.setEllipsize(TextUtils.TruncateAt.END);t.setIncludeFontPadding(false);return t;
    }
    private TextView control(String symbol,String description,boolean primary,Runnable action){
        TextView t=text(symbol,primary?18:17,Typeface.DEFAULT_BOLD,primary?Color.rgb(65,56,65):ink);
        t.setGravity(Gravity.CENTER);t.setContentDescription(description);t.setClickable(true);
        t.setBackground(pill(primary?0xeefaf7f6:0x25ffffff,0xddffffff,99));t.setOnClickListener(v->action.run());
        return t;
    }
    private Bitmap background(String key){
        if(key==null)key="1";
        try(InputStream in=key.matches("(?:[1-9]|1[0-1])")?getAssets().open("art/"+key+".webp"):
                key.matches("u-[a-z0-9-]+\\.webp")?new FileInputStream(new File(new File(getFilesDir(),"artwork"),key)):getAssets().open("art/1.webp")){
            return BitmapFactory.decodeStream(in);
        }catch(Exception e){return null;}
    }
    private void createStrip(String artwork){
        DisplayMetrics m=new DisplayMetrics();manager.getDefaultDisplay().getRealMetrics(m);
        int width=Math.min(dp(380),m.widthPixels-dp(16));
        int type=Build.VERSION.SDK_INT>=26?WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY:WindowManager.LayoutParams.TYPE_PHONE;
        params=new WindowManager.LayoutParams(width,dp(76),type,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        params.gravity=Gravity.TOP|Gravity.LEFT;
        params.x=Math.max(0,Math.min(m.widthPixels-width,getSharedPreferences("floating",MODE_PRIVATE).getInt("x",dp(8))));
        params.y=Math.max(0,Math.min(m.heightPixels-dp(76),getSharedPreferences("floating",MODE_PRIVATE).getInt("y",dp(120))));
        frame=new FrameLayout(this);
        frame.setBackground(pill(0xffe8e1e3,0xfff9f5f4,22));frame.setClipToOutline(true);
        ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.CENTER_CROP);Bitmap bg=background(artwork);if(bg!=null)image.setImageBitmap(bg);
        frame.addView(image,new FrameLayout.LayoutParams(-1,-1));
        View wash=new View(this);wash.setBackgroundColor(ink==Color.WHITE?0x770e0a10:0x66f9ecef);frame.addView(wash,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(11),dp(6),dp(7),dp(6));
        frame.addView(row,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout info=new LinearLayout(this);info.setOrientation(LinearLayout.VERTICAL);info.setGravity(Gravity.CENTER_VERTICAL);
        row.addView(info,new LinearLayout.LayoutParams(0,-1,1));
        title=text("veilradio.",24,optical,ink);artist=text("local player",10,mono,ink);
        info.addView(title,new LinearLayout.LayoutParams(-1,0,1));info.addView(artist,new LinearLayout.LayoutParams(-1,0,1));
        enableDrag(info);enableDrag(title);enableDrag(artist);
        TextView prev=control("‹","Previous",false,()->skip(false));
        play=control("▶","Play or pause",true,()->{if(player==null||player.getMediaItemCount()==0)expand();else if(player.isPlaying())player.pause();else player.play();});
        TextView next=control("›","Next",false,()->skip(true));
        TextView open=control("⛶","Expand player",false,this::expand),close=control("×","Close floating player",false,this::stopSelf);
        for(TextView v:new TextView[]{prev,play,next,open,close}){
            int size=v==play?dp(38):dp(30);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(size,size);p.leftMargin=dp(3);row.addView(v,p);
        }
        View rim=new View(this);rim.setBackground(pill(Color.TRANSPARENT,0xdfffffff,22));rim.setClickable(false);frame.addView(rim,new FrameLayout.LayoutParams(-1,-1));
        manager.addView(frame,params);visible=true;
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
        params.width=Math.min(dp(380),m.widthPixels-dp(16));params.x=Math.min(params.x,m.widthPixels-params.width);params.y=Math.min(params.y,m.heightPixels-params.height);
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
