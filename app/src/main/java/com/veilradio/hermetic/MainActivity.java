package com.veilradio.hermetic;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.*;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.view.*;
import android.widget.Toast;
import java.io.*;
import androidx.webkit.WebViewAssetLoader;
import androidx.media3.common.*;
import androidx.media3.session.*;
import com.google.common.util.concurrent.ListenableFuture;
import org.json.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private static final int FILES = 31, FOLDER = 32, ART = 34, FONT = 35, PRIMARY_AUDIO = 36;
    private static final String PRIMARY_PATH="Download/veilplayer/";
    private static final String PRIMARY_DOCUMENT="primary:Download/veilplayer";
    private volatile File artworkDir;
    private volatile String artworkList = "[]", fontList = "[]";
    private boolean waitingOverlay;
    private String floatConfig = "{}";
    private int safeTop=0, safeBottom=0;
    private WebView web;
    private final Map<String,byte[]> motionClips = new HashMap<>();
    private MediaController player;
    private ListenableFuture<MediaController> future;
    private android.content.SharedPreferences prefs;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private volatile String library = "[]", folders = "[]", state = "{}", telegram = "{}";
    private volatile boolean scanning;
    private volatile String primaryStatus="checking";
    private boolean firstPrimaryResume=true;
    private String error = "";
    private final Runnable pulse = new Runnable() {
        public void run() {
            updateState();
            telegram = TelegramListener.nowPlaying(MainActivity.this).toString();
            handler.postDelayed(this, 400);
        }
    };
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        configureFullscreenWindow();
        prefs = getSharedPreferences("veilradio", MODE_PRIVATE);
        library = prefs.getString("library", "[]");
        folders = prefs.getString("folders", "[]");
        fontList = prefs.getString("customFonts","[]");
        web = new WebView(this);
        web.setBackgroundColor(0xffe8e6d8);
        // Draw the artwork over the entire display. Only the controls get safe-cutout padding.
        web.setOnApplyWindowInsetsListener((view,insets)->{
            if(Build.VERSION.SDK_INT>=28){
                DisplayCutout c=insets.getDisplayCutout();
                safeTop=c==null?0:c.getSafeInsetTop();
                safeBottom=c==null?0:c.getSafeInsetBottom();
                sendSafeInsets();
            }
            return insets;
        });
        setContentView(web);
        // The player should open even if the optional artwork storage cannot initialise.
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/user-art/", this::serveArtwork)
            .addPathHandler("/user-font/", this::serveFont).build();
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        // The built-in backgrounds are silent and must start without a tap.
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                WebResourceResponse clip=serveMotionClip(request);
                return clip!=null?clip:loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (HOME.equals(url)) { sendSafeInsets(); v.evaluateJavascript(
                    "Boolean(document.getElementById('nav') && document.getElementById('nav').children.length>=3)",
                    value -> android.util.Log.i("Veilradio", "Player UI mounted: " + value)); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        web.loadUrl(HOME);
        web.post(() -> {
            immersive();
            try {
                artworkDir = new File(getFilesDir(), "artwork");
                if (artworkDir.isDirectory() || artworkDir.mkdirs()) updateArtworkList();
                else artworkDir = null;
            } catch (RuntimeException e) {
                artworkDir = null;
                android.util.Log.w("Veilradio", "Artwork storage unavailable", e);
            }
        });
        try { connectPlayback(); }
        catch (RuntimeException e) {
            error = "Playback service unavailable";
            android.util.Log.e("Veilradio", "Playback connection failed", e);
        }
        handler.post(pulse);
    }
    private void connectPlayback() {
        SessionToken token = new SessionToken(this, new ComponentName(this, PlaybackService.class));
        future = new MediaController.Builder(this, token).buildAsync();
        future.addListener(() -> {
            try {
                player = future.get();
                player.addListener(new Player.Listener() {
                    @Override public void onPlayerError(PlaybackException e) { error = "This file could not be played: " + e.getErrorCodeName(); updateState(); }
                    @Override public void onMediaItemTransition(MediaItem item, int reason) { error = ""; updateState(); }
                });
                if (player.getMediaItemCount() == 0) {
                    String queue = prefs.getString("queue", "[]");
                    if (!"[]".equals(queue)) loadQueue(queue, prefs.getInt("index", 0), false, prefs.getLong("position", 0));
                    player.setVolume(prefs.getFloat("volume", 1));
                    player.setRepeatMode(prefs.getBoolean("repeat", false) ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_ALL);
                }
            } catch (Exception e) { error = "Playback service unavailable"; }
        }, getMainExecutorCompat());
    }
    private java.util.concurrent.Executor getMainExecutorCompat() { return command -> runOnUiThread(command); }
    private static JSONArray array(String s) { try { return new JSONArray(s); } catch (Exception e) { return new JSONArray(); } }
    private void storeLibrary(JSONArray list) {
        library = list.toString(); prefs.edit().putString("library", library).apply();
    }
    private void storeFolders(JSONArray list) {
        folders = list.toString(); prefs.edit().putString("folders", folders).apply();
    }
    private void updateState() {
        JSONObject o = new JSONObject();
        try {
            o.put("ready", player != null); o.put("scanning", scanning); o.put("error", error); o.put("primaryStatus",primaryStatus);
            if (player != null) {
                MediaItem item = player.getCurrentMediaItem();
                if (item != null) {
                    o.put("id", item.mediaId);
                    o.put("title", item.mediaMetadata.title);
                    o.put("artist", item.mediaMetadata.artist);
                    prefs.edit().putInt("index", player.getCurrentMediaItemIndex()).putLong("position", player.getCurrentPosition()).apply();
                }
                o.put("playing", player.isPlaying());
                o.put("position", Math.max(0, player.getCurrentPosition()));
                o.put("duration", Math.max(0, player.getDuration()));
                o.put("repeat", player.getRepeatMode()==Player.REPEAT_MODE_ONE);
                o.put("shuffle", player.getShuffleModeEnabled());
                o.put("volume", player.getVolume());
                o.put("speed", player.getPlaybackParameters().speed);
                o.put("pitch", player.getPlaybackParameters().pitch);
                o.put("a", PlaybackService.loopA); o.put("b", PlaybackService.loopB);
            }
        } catch (Exception ignored) {}
        state = o.toString();
    }
    private void loadQueue(String ids, int idx, boolean play, long start) {
        if (player == null) return;
        JSONArray request = array(ids), all = array(library);
        Map<String,JSONObject> tracks = new HashMap<>();
        for (int i=0;i<all.length();i++) { JSONObject t=all.optJSONObject(i); if(t!=null) tracks.put(t.optString("id"),t); }
        List<MediaItem> items = new ArrayList<>();
        JSONArray valid = new JSONArray();
        for (int i=0;i<request.length();i++) {
            String id=request.optString(i); JSONObject t=tracks.get(id); if(t==null) continue;
            items.add(new MediaItem.Builder().setMediaId(id).setUri(Uri.parse(t.optString("uri")))
                .setMediaMetadata(new MediaMetadata.Builder().setTitle(t.optString("title")).setArtist(t.optString("artist")).build()).build());
            valid.put(id);
        }
        if (items.isEmpty()) return;
        PlaybackService.loopA = PlaybackService.loopB = -1;
        error = "";
        player.setMediaItems(items, Math.max(0,Math.min(idx, items.size()-1)), Math.max(0,start));
        player.prepare(); player.setPlayWhenReady(play);
        prefs.edit().putString("queue", valid.toString()).apply();
        updateState();
    }
    private File primaryDirectory() {
        return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),"veilplayer");
    }
    private boolean hasAudioPermission() {
        return checkSelfPermission(Build.VERSION.SDK_INT>=33?Manifest.permission.READ_MEDIA_AUDIO:Manifest.permission.READ_EXTERNAL_STORAGE)==PackageManager.PERMISSION_GRANTED;
    }
    private boolean hasPrimaryTree() {
        for (android.content.UriPermission grant : getContentResolver().getPersistedUriPermissions()) {
            try {
                if (grant.isReadPermission() && PRIMARY_DOCUMENT.equalsIgnoreCase(DocumentsContract.getTreeDocumentId(grant.getUri()))) {
                    JSONArray list=array(folders);
                    for(int i=0;i<list.length();i++) if(grant.getUri().toString().equals(list.optString(i))) return true;
                }
            } catch(Exception ignored) {}
        }
        return false;
    }
    private void askPrimaryAccess() {
        if(hasPrimaryTree()||hasAudioPermission()){sync();return;}
        prefs.edit().putBoolean("primaryPermissionAsked",true).apply();
        String[] permissions=Build.VERSION.SDK_INT>=33?new String[]{Manifest.permission.READ_MEDIA_AUDIO}:
            Build.VERSION.SDK_INT>=29?new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}:
            new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,Manifest.permission.WRITE_EXTERNAL_STORAGE};
        requestPermissions(permissions,PRIMARY_AUDIO);
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==PRIMARY_AUDIO){sync(false);}
    }

    // Scoped storage: never request full filesystem access. If mkdir is not allowed, create a
    // small app-owned instruction file in Downloads via MediaStore to establish the directory.
    private boolean ensurePrimaryDirectory(){
        if(hasPrimaryTree()) return true;
        try {
            File dir=primaryDirectory();
            if(dir.isDirectory()||dir.mkdirs()) return true;
        }catch(RuntimeException ignored){}
        if(Build.VERSION.SDK_INT<29)return false;
        String savedMarker=prefs.getString("primaryMarkerUri","");
        if(!savedMarker.isEmpty())try(android.os.ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(Uri.parse(savedMarker),"r")){
            if(fd!=null)return true;
        }catch(Exception ignored){}
        Uri marker=null;
        try {
            ContentValues values=new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME,"Veilradio - add music here.txt");
            values.put(MediaStore.MediaColumns.MIME_TYPE,"text/plain");
            values.put(MediaStore.MediaColumns.RELATIVE_PATH,PRIMARY_PATH);
            values.put(MediaStore.MediaColumns.IS_PENDING,1);
            marker=getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);
            if(marker==null)return false;
            try(OutputStream out=getContentResolver().openOutputStream(marker)){
                if(out==null)throw new IOException("Cannot create primary folder");
                out.write("Place your audio files in this folder. Veilradio automatically imports indexed music from Download/veilplayer.\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            ContentValues ready=new ContentValues();ready.put(MediaStore.MediaColumns.IS_PENDING,0);
            getContentResolver().update(marker,ready,null,null);
            prefs.edit().putString("primaryMarkerUri",marker.toString()).apply();
            return true;
        } catch(Exception e) {
            if(marker!=null)try{getContentResolver().delete(marker,null,null);}catch(Exception ignored){}
            return false;
        }
    }

    private String primaryStorageKey(Uri uri) {
        try {
            String doc=DocumentsContract.getDocumentId(uri);
            if(doc.regionMatches(true,0,"primary:"+PRIMARY_PATH,0,("primary:"+PRIMARY_PATH).length()))return doc;
        } catch(Exception ignored){}
        try {
            // MediaStore-backed tracks may already have been imported through the document picker.
            if("media".equals(uri.getAuthority())&&Build.VERSION.SDK_INT>=29){
                try(Cursor c=getContentResolver().query(uri,new String[]{MediaStore.MediaColumns.RELATIVE_PATH,MediaStore.MediaColumns.DISPLAY_NAME},null,null,null)){
                    if(c!=null&&c.moveToFirst()){
                        String path=c.getString(0),name=c.getString(1);
                        if(path!=null&&name!=null&&path.regionMatches(true,0,PRIMARY_PATH,0,PRIMARY_PATH.length()))return "primary:"+path+name;
                    }
                }
            }
        }catch(Exception ignored){}
        return "";
    }
    private void scanPrimary(Map<String,JSONObject> tracks){
        if(hasPrimaryTree()){primaryStatus="ready";return;} // the existing document grant is authoritative
        boolean prepared=ensurePrimaryDirectory();
        if(!hasAudioPermission()){primaryStatus="permission";return;}
        try {
            Uri collection=Build.VERSION.SDK_INT>=29?MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY):MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
            String pathColumn=Build.VERSION.SDK_INT>=29?MediaStore.MediaColumns.RELATIVE_PATH:MediaStore.MediaColumns.DATA;
            String[] columns={MediaStore.Audio.Media._ID,MediaStore.MediaColumns.DISPLAY_NAME,pathColumn};
            String prefix=Build.VERSION.SDK_INT>=29?PRIMARY_PATH:primaryDirectory().getAbsolutePath()+"/";
            try(Cursor c=getContentResolver().query(collection,columns,pathColumn+" LIKE ?",new String[]{prefix+"%"},null)){
                if(c!=null)while(c.moveToNext()){
                    long id=c.getLong(0);String name=c.getString(1),path=c.getString(2);
                    if(path==null||name==null||!path.regionMatches(true,0,prefix,0,prefix.length()))continue;
                    String key=Build.VERSION.SDK_INT>=29?"primary:"+path+name:"primary:"+PRIMARY_PATH+path.substring(prefix.length());
                    addTrack(tracks,ContentUris.withAppendedId(collection,id),name,key);
                    prepared=true;
                }
            }
            primaryStatus=prepared?"ready":"unavailable";
        }catch(Exception e){primaryStatus="unavailable";}
    }
    private void choose(boolean folder) {
        Intent i=new Intent(folder ? Intent.ACTION_OPEN_DOCUMENT_TREE : Intent.ACTION_OPEN_DOCUMENT);
        if (folder && android.os.Build.VERSION.SDK_INT >= 26) {
            i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", PRIMARY_DOCUMENT));
        }
        if (!folder) { i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("audio/*"); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true); }
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(i, folder ? FOLDER : FILES);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (result!=RESULT_OK || data==null) return;
        if(request==FONT && data.getData()!=null){
            Uri uri=data.getData();
            worker.execute(()->{boolean success=importFont(uri);runOnUiThread(()->Toast.makeText(this,success?"Font added to Type":"Could not open this OTF / TTF font",Toast.LENGTH_SHORT).show());});
        } else if(request==ART) {
            List<Uri> uris = new ArrayList<>();
            if(data.getClipData()!=null) for(int j=0;j<data.getClipData().getItemCount();j++) uris.add(data.getClipData().getItemAt(j).getUri());
            else if(data.getData()!=null) uris.add(data.getData());
            worker.execute(()->{int count=0;for(Uri u:uris)if(importArtwork(u))count++;updateArtworkList();final int added=count;runOnUiThread(()->Toast.makeText(this,added>0?added+" image(s) added":"Could not open image",Toast.LENGTH_SHORT).show());});
        } else if(request==FOLDER && data.getData()!=null) {
            Uri uri=data.getData(); persist(uri); JSONArray f=array(folders);
            boolean exists=false; for(int j=0;j<f.length();j++) if(uri.toString().equals(f.optString(j))) exists=true;
            if(!exists) f.put(uri.toString());
            storeFolders(f); sync();
        } else if(request==FILES) {
            List<Uri> uris=new ArrayList<>();
            if(data.getClipData()!=null) for(int j=0;j<data.getClipData().getItemCount();j++) uris.add(data.getClipData().getItemAt(j).getUri());
            else if(data.getData()!=null) uris.add(data.getData());
            for(Uri u:uris) persist(u);
            worker.execute(()->{ scanning=true; try { LinkedHashMap<String,JSONObject> tracks=trackMap(); for(Uri u:uris) addTrack(tracks,u,""); saveMap(tracks); } finally { scanning=false; } });
        }
    }
    private void persist(Uri u) { try { getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION); }catch(Exception e){ error="Cannot retain file permission"; } }
    private LinkedHashMap<String,JSONObject> trackMap() {
        LinkedHashMap<String,JSONObject> result=new LinkedHashMap<>();
        JSONArray a=array(library);
        for(int j=0;j<a.length();j++) { JSONObject t=a.optJSONObject(j); if(t!=null) {
            if(!t.has("primaryKey"))try {t.put("primaryKey",primaryStorageKey(Uri.parse(t.optString("uri"))));}catch(JSONException ignored){}
            result.put(t.optString("id",t.optString("uri")),t);
        } }
        return result;
    }
    private void saveMap(Map<String,JSONObject> map) { JSONArray a=new JSONArray(); for(JSONObject t:map.values()) a.put(t); storeLibrary(a); }
    private void addTrack(Map<String,JSONObject> map,Uri u,String name) {
        addTrack(map,u,name,primaryStorageKey(u));
    }
    private void addTrack(Map<String,JSONObject> map,Uri u,String name,String primaryKey) {
        if(map.containsKey(u.toString())) return;
        if(!primaryKey.isEmpty())for(JSONObject t:map.values()){
            if(primaryKey.equals(t.optString("primaryKey"))){
                // Preserve the old ID (and therefore playlists and edits); prefer an accessible
                // source if the old document/MediaStore permission has since been revoked.
                try(android.os.ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(Uri.parse(t.optString("uri")),"r")){
                    if(fd!=null)return;
                }catch(Exception ignored){}
                try{t.put("uri",u.toString());}catch(JSONException ignored){}
                return;
            }
        }
        try {
            if(name.isEmpty()) try(Cursor c=getContentResolver().query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){ if(c!=null&&c.moveToFirst()) name=c.getString(0); }
            String title=name.replaceFirst("(?i)\\.[^.]+$",""), artist="";
            if(title.contains(" - ")) { int sep=title.indexOf(" - "); artist=title.substring(0,sep); title=title.substring(sep+3); }
            MediaMetadataRetriever r=new MediaMetadataRetriever();
            try {
                r.setDataSource(this,u);
                String t=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE), a=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
                if(t!=null&&!t.trim().isEmpty()) title=t; if(a!=null&&!a.trim().isEmpty()) artist=a;
            } catch(Exception ignored){} finally{ try{r.release();}catch(Exception ignored){} }
            JSONObject o=new JSONObject(); o.put("id",u.toString()); o.put("uri",u.toString()); o.put("title",title.isEmpty()?"Untitled":title); o.put("artist",artist); if(!primaryKey.isEmpty())o.put("primaryKey",primaryKey);
            map.put(u.toString(),o);
        } catch(Exception ignored){}
    }
    private void sync(){sync(true);}
    private void sync(boolean showTransmission) {
        worker.execute(()->{
            if(showTransmission)scanning=true;
            try {
                LinkedHashMap<String,JSONObject> tracks=trackMap(); JSONArray a=array(folders);
                scanPrimary(tracks);
                for(int i=0;i<a.length();i++) {
                    try { Uri root=Uri.parse(a.optString(i)); walk(root,DocumentsContract.getTreeDocumentId(root),tracks,0); }
                    catch(Exception e){ error="Some folders could not be scanned. Re-add their permissions."; }
                }
                saveMap(tracks);
            } finally{ scanning=false; }
        });
    }
    private void walk(Uri tree,String parent,Map<String,JSONObject> map,int depth) {
        if(depth>48) return;
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,parent);
        String[] columns={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};
        try(Cursor c=getContentResolver().query(children,columns,null,null,null)){
            if(c==null) return;
            while(c.moveToNext()){
                String id=c.getString(0),name=c.getString(1),mime=c.getString(2);
                if(DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) walk(tree,id,map,depth+1);
                else if((mime!=null&&mime.startsWith("audio/"))||(name!=null&&name.matches("(?i).*\\.(mp3|flac|wav|ogg|opus|m4a|aac|aiff|alac|wma|webm)$")))
                    addTrack(map,DocumentsContract.buildDocumentUriUsingTree(tree,id),name==null?"":name);
            }
        }
    }
    private void configureFullscreenWindow() {
        Window w=getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS|WindowManager.LayoutParams.FLAG_FULLSCREEN);
        w.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS|WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        w.setStatusBarColor(android.graphics.Color.TRANSPARENT);
        w.setNavigationBarColor(android.graphics.Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=28){
            WindowManager.LayoutParams a=w.getAttributes();
            a.layoutInDisplayCutoutMode=Build.VERSION.SDK_INT>=30?WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS:WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(a);
        }
        if(Build.VERSION.SDK_INT>=29){w.setStatusBarContrastEnforced(false);w.setNavigationBarContrastEnforced(false);}
        if(Build.VERSION.SDK_INT>=30)w.setDecorFitsSystemWindows(false);
    }
    private void sendSafeInsets(){
        if(web==null)return;
        float d=getResources().getDisplayMetrics().density;
        int top=Math.round(safeTop/d), bottom=Math.round(safeBottom/d);
        web.evaluateJavascript("(function(){document.documentElement.style.setProperty('--safe-top','"+top+"px');document.documentElement.style.setProperty('--safe-bottom','"+bottom+"px');})()",null);
    }
    private void immersive() {
        try {
            final Window w=getWindow();final View decor=w.getDecorView();
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
            if(Build.VERSION.SDK_INT>=30&&decor.isAttachedToWindow()){
                WindowInsetsController controller=w.getInsetsController();
                if(controller!=null){
                    controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(WindowInsets.Type.systemBars());
                }
            }
            if(web!=null)web.requestApplyInsets();
        } catch (RuntimeException e) {
            android.util.Log.w("Veilradio", "Fullscreen temporarily unavailable", e);
        }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.post(this::immersive);
        if(firstPrimaryResume || hasAudioPermission() || hasPrimaryTree()){
            firstPrimaryResume=false;
            sync(false);
        }
        if(!hasAudioPermission()&&!hasPrimaryTree()&&!prefs.getBoolean("primaryPermissionAsked",false)){
            prefs.edit().putBoolean("primaryPermissionAsked",true).apply();
            handler.postDelayed(()->{if(!isFinishing()&&!isDestroyed()&&!hasAudioPermission())askPrimaryAccess();},600);
        }
        if (waitingOverlay) {
            waitingOverlay = false;
            if (Settings.canDrawOverlays(this)) launchFloating();
            else Toast.makeText(this,"Allow display over other apps to use floating mode.",Toast.LENGTH_LONG).show();
        } else if (FloatingPlayerService.isVisible()) {
            try { stopService(new Intent(this,FloatingPlayerService.class)); }
            catch (RuntimeException e) { android.util.Log.w("Veilradio", "Overlay cleanup unavailable", e); }
        }
    }
    private void requestFloating(String config) {
        floatConfig = config==null?"{}":config;
        if (Settings.canDrawOverlays(this)) { launchFloating(); return; }
        waitingOverlay = true;
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:"+getPackageName())));
        } catch (Exception e) {
            waitingOverlay = false;
            Toast.makeText(this,"Floating permission is unavailable on this device.",Toast.LENGTH_LONG).show();
        }
    }
    private void launchFloating() {
        try {
            Intent i = new Intent(this,FloatingPlayerService.class).putExtra("config",floatConfig);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
            moveTaskToBack(true);
        } catch (Exception e) { Toast.makeText(this,"Could not start floating player.",Toast.LENGTH_SHORT).show(); }
    }
    private void chooseArtwork() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        startActivityForResult(i,ART);
    }
    private static boolean isCustomArtwork(String id) {
        return id != null && id.matches("u-[a-z0-9-]+\\.webp");
    }
    private void updateArtworkList() {
        JSONArray a = new JSONArray();
        if (artworkDir != null) {
            String[] names = artworkDir.list((dir,name)->isCustomArtwork(name));
            if(names!=null){Arrays.sort(names);for(String name:names)a.put(name);}
        }
        artworkList = a.toString();
    }
    // WebView's media decoder uses byte ranges when loading/looping MP4.
    // Only the two bundled, same-origin silent clips may be served here.
    private WebResourceResponse serveMotionClip(WebResourceRequest request) {
        Uri url=request.getUrl();
        String path=url.getPath();
        if(!"https".equals(url.getScheme()) || !"appassets.androidplatform.net".equals(url.getHost()) ||
                path==null || !path.matches("/assets/motion/(15|16)\\.mp4")) return null;
        try {
            byte[] data;
            synchronized(motionClips) {
                data=motionClips.get(path);
                if(data==null){
                    try(InputStream stream=getAssets().open(path.substring("/assets/".length()));
                        ByteArrayOutputStream out=new ByteArrayOutputStream()){
                        byte[] buffer=new byte[16384]; int n;
                        while((n=stream.read(buffer))!=-1)out.write(buffer,0,n);
                        data=out.toByteArray();
                    }
                    motionClips.put(path,data);
                }
            }
            long start=0,end=data.length-1;
            String range=null;
            for(Map.Entry<String,String> entry:request.getRequestHeaders().entrySet())
                if("range".equalsIgnoreCase(entry.getKey()))range=entry.getValue();
            Map<String,String> headers=new HashMap<>();
            headers.put("Accept-Ranges","bytes");
            boolean partial=range!=null;
            if(partial){
                try{
                    if(!range.matches("bytes=([0-9]+-[0-9]*|-[0-9]+)"))throw new NumberFormatException();
                    String[] limits=range.substring(6).split("-",-1);
                    if(limits[0].isEmpty()){
                        long tail=Long.parseLong(limits[1]);
                        if(tail<=0)throw new NumberFormatException();
                        start=Math.max(0,data.length-tail);
                    }else{
                        start=Long.parseLong(limits[0]);
                        if(!limits[1].isEmpty())end=Math.min(end,Long.parseLong(limits[1]));
                    }
                    if(start<0||start>end||start>=data.length)throw new NumberFormatException();
                }catch(NumberFormatException e){
                    headers.put("Content-Range","bytes */"+data.length);
                    return new WebResourceResponse("video/mp4",null,416,"Range Not Satisfiable",headers,new ByteArrayInputStream(new byte[0]));
                }
                headers.put("Content-Range","bytes "+start+"-"+end+"/"+data.length);
            }
            int length=(int)(end-start+1);
            headers.put("Content-Length",Integer.toString(length));
            return new WebResourceResponse("video/mp4",null,partial?206:200,partial?"Partial Content":"OK",
                    headers,new ByteArrayInputStream(data,(int)start,length));
        }catch(IOException|RuntimeException e){
            android.util.Log.w("Veilradio","Living artwork unavailable",e);
            return null;
        }
    }
    private WebResourceResponse serveArtwork(String id) {
        // Only our own generated artwork names are allowed, never arbitrary app files.
        if (!isCustomArtwork(id) || artworkDir == null) return null;
        try {
            File f = new File(artworkDir, id);
            if (!f.isFile() || !f.getCanonicalFile().getParentFile().equals(artworkDir.getCanonicalFile())) return null;
            return new WebResourceResponse("image/webp", null, new FileInputStream(f));
        } catch (IOException | RuntimeException e) { return null; }
    }
    private boolean importArtwork(Uri uri) {
        if (artworkDir == null) return false;
        Bitmap bitmap = null; File out = null;
        try {
            if (Build.VERSION.SDK_INT>=28) {
                bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(),uri),(decoder,info,source)->{
                    int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                    float scale=Math.min(1f,1600f/Math.max(w,h));
                    decoder.setTargetSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                });
            } else {
                BitmapFactory.Options opts = new BitmapFactory.Options();opts.inJustDecodeBounds=true;
                try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,opts);}
                opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>1600)opts.inSampleSize*=2;
                opts.inJustDecodeBounds=false;
                try(InputStream in=getContentResolver().openInputStream(uri)){bitmap=BitmapFactory.decodeStream(in,null,opts);}
            }
            if(bitmap==null)return false;
            out = new File(artworkDir,"u-"+System.currentTimeMillis()+"-"+UUID.randomUUID()+".webp");
            try(FileOutputStream stream=new FileOutputStream(out)){if(!bitmap.compress(Bitmap.CompressFormat.WEBP,90,stream))throw new IOException("Image encoding failed");}
            return true;
        } catch(Exception e) { if(out!=null)out.delete();return false; }
        finally { if(bitmap!=null)bitmap.recycle(); }
    }
    private void removeArtwork(String id) {
        if(!isCustomArtwork(id)||artworkDir==null)return;
        worker.execute(()->{File f=new File(artworkDir,id);if(f.isFile()) f.delete();updateArtworkList();});
    }
    private static boolean isCustomFont(String id){return id!=null&&id.matches("f-[a-z0-9-]+\\.(otf|ttf)");}
    private WebResourceResponse serveFont(String id){
        if(!isCustomFont(id))return null;
        try{
            File dir=new File(getFilesDir(),"fonts"), f=new File(dir,id);
            if(!f.isFile()||!f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile()))return null;
            return new WebResourceResponse(id.endsWith(".otf")?"font/otf":"font/ttf",null,new FileInputStream(f));
        }catch(IOException|RuntimeException e){return null;}
    }
    private void chooseFont(){
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);startActivityForResult(i,FONT);
    }
    private boolean importFont(Uri uri){
        File temp=null, out=null;
        try{
            String name="Custom font";
            try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}
            File dir=new File(getFilesDir(),"fonts");if(!dir.isDirectory()&&!dir.mkdirs())return false;
            temp=File.createTempFile("font-", ".tmp",dir);
            byte[] buf=new byte[16384];
            try(InputStream stream=getContentResolver().openInputStream(uri);FileOutputStream file=new FileOutputStream(temp)){
                if(stream==null)return false;int count=0,n;while((n=stream.read(buf))>0){count+=n;if(count>8*1024*1024)throw new IOException("Font size");file.write(buf,0,n);}
            }
            byte[] magic=new byte[4];try(InputStream in=new FileInputStream(temp)){if(in.read(magic)!=4)return false;}
            boolean otf=magic[0]=='O'&&magic[1]=='T'&&magic[2]=='T'&&magic[3]=='O';
            boolean ttf=magic[0]==0&&magic[1]==1&&magic[2]==0&&magic[3]==0;
            if(!otf&&!ttf)return false;
            String id="f-"+UUID.randomUUID()+(otf?".otf":".ttf");out=new File(dir,id);if(!temp.renameTo(out))return false;
            try{android.graphics.Typeface.createFromFile(out);}catch(RuntimeException e){out.delete();return false;}
            String display=name==null?"Custom font":name.replaceFirst("(?i)\\.(otf|ttf)$","").trim();
            if(display.isEmpty())display="Custom font";if(display.length()>80)display=display.substring(0,80);
            JSONObject font=new JSONObject();font.put("id",id);font.put("name",display);
            JSONArray list=array(fontList);list.put(font);fontList=list.toString();prefs.edit().putString("customFonts",fontList).apply();return true;
        }catch(Exception e){if(out!=null)out.delete();return false;}finally{if(temp!=null)temp.delete();}
    }
    public class Bridge {
        @JavascriptInterface public String customArt(){return artworkList;}
        @JavascriptInterface public String customFonts(){return fontList;}
        @JavascriptInterface public void importFont(){runOnUiThread(()->chooseFont());}
        @JavascriptInterface public void importArt(){runOnUiThread(()->chooseArtwork());}
        @JavascriptInterface public void deleteArt(String id){removeArtwork(id);}
        @JavascriptInterface public void floatPlayer(String config){runOnUiThread(()->requestFloating(config));}
        @JavascriptInterface public String library(){return library;}
        @JavascriptInterface public String folders(){return folders;}
        @JavascriptInterface public String state(){return state;}
        @JavascriptInterface public String telegram(){return telegram;}
        @JavascriptInterface public void importFiles(){runOnUiThread(()->choose(false));}
        @JavascriptInterface public void addFolder(){runOnUiThread(()->choose(true));}
        @JavascriptInterface public void allowPrimary(){runOnUiThread(()->askPrimaryAccess());}
        @JavascriptInterface public void sync(){MainActivity.this.sync();}
        @JavascriptInterface public void queue(String ids,int index){runOnUiThread(()->loadQueue(ids,index,true,0));}
        @JavascriptInterface public void toggle(){runOnUiThread(()->{if(player!=null){if(player.isPlaying())player.pause();else{if(player.getPlaybackState()==Player.STATE_ENDED)player.seekTo(0); player.play();} updateState();}});}
        @JavascriptInterface public void next(){runOnUiThread(()->{if(player!=null&&player.getMediaItemCount()>0){int n=player.getNextMediaItemIndex();if(n<0)n=0;player.seekToDefaultPosition(n);updateState();}});}
        @JavascriptInterface public void previous(){runOnUiThread(()->{if(player!=null&&player.getMediaItemCount()>0){int n=player.getPreviousMediaItemIndex();if(n<0)n=player.getMediaItemCount()-1;player.seekToDefaultPosition(n);updateState();}});}
        @JavascriptInterface public void seek(long ms){runOnUiThread(()->{if(player!=null)player.seekTo(Math.max(0,ms));});}
        @JavascriptInterface public void repeat(boolean value){runOnUiThread(()->{if(player!=null){player.setRepeatMode(value?Player.REPEAT_MODE_ONE:Player.REPEAT_MODE_ALL);prefs.edit().putBoolean("repeat",value).apply();updateState();}});}
        @JavascriptInterface public void shuffle(boolean value){runOnUiThread(()->{if(player!=null)player.setShuffleModeEnabled(value);});}
        @JavascriptInterface public void volume(float value){runOnUiThread(()->{if(player!=null){player.setVolume(Math.max(0,Math.min(1,value)));prefs.edit().putFloat("volume",player.getVolume()).apply();}});}
        @JavascriptInterface public void effects(float speed,float pitch){runOnUiThread(()->{if(player!=null)player.setPlaybackParameters(new PlaybackParameters(Math.max(.5f,Math.min(2,speed)),Math.max(.5f,Math.min(2,pitch))));});}
        @JavascriptInterface public void loop(long a,long b){runOnUiThread(()->{PlaybackService.loopA=a;PlaybackService.loopB=b;PlaybackService.loopId=player!=null&&player.getCurrentMediaItem()!=null?player.getCurrentMediaItem().mediaId:"";});}
        @JavascriptInterface public void edit(String id,String title,String artist){worker.execute(()->{LinkedHashMap<String,JSONObject> m=trackMap();JSONObject t=m.get(id);if(t==null)return;try{t.put("title",title);t.put("artist",artist);saveMap(m);}catch(Exception ignored){} });}
        @JavascriptInterface public void copy(String value){runOnUiThread(()->{android.content.ClipboardManager c=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);c.setPrimaryClip(ClipData.newPlainText("Veilradio",value));});}
        @JavascriptInterface public void telegramPermission(){runOnUiThread(()->startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));}
        @JavascriptInterface public void audioSettings(){runOnUiThread(()->startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)));}
        @JavascriptInterface public void notifications(){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},33);});}
    }
    @Override protected void onDestroy(){
        handler.removeCallbacksAndMessages(null);
        if(future!=null)MediaController.releaseFuture(future);
        if(web!=null){web.removeJavascriptInterface("Native");web.destroy();}
        worker.shutdown();super.onDestroy();
    }
}
