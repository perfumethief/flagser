package com.veilradio.player.android;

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
import android.provider.Settings;
import android.webkit.*;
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
    private static final int FILES = 31, FOLDER = 32;
    private WebView web;
    private MediaController player;
    private ListenableFuture<MediaController> future;
    private android.content.SharedPreferences prefs;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private volatile String library = "[]", folders = "[]", state = "{}", telegram = "{}";
    private volatile boolean scanning;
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
        getWindow().setStatusBarColor(0xffe4dce0);
        getWindow().setNavigationBarColor(0xffe4dce0);
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        prefs = getSharedPreferences("veilradio", MODE_PRIVATE);
        library = prefs.getString("library", "[]");
        folders = prefs.getString("folders", "[]");
        web = new WebView(this);
        setContentView(web);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        web.loadUrl(HOME);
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
        handler.post(pulse);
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
            o.put("ready", player != null); o.put("scanning", scanning); o.put("error", error);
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
    private void choose(boolean folder) {
        Intent i=new Intent(folder ? Intent.ACTION_OPEN_DOCUMENT_TREE : Intent.ACTION_OPEN_DOCUMENT);
        if (!folder) { i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("audio/*"); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true); }
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(i, folder ? FOLDER : FILES);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (result!=RESULT_OK || data==null) return;
        if(request==FOLDER && data.getData()!=null) {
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
        for(int j=0;j<a.length();j++) { JSONObject t=a.optJSONObject(j); if(t!=null) result.put(t.optString("uri"),t); }
        return result;
    }
    private void saveMap(Map<String,JSONObject> map) { JSONArray a=new JSONArray(); for(JSONObject t:map.values()) a.put(t); storeLibrary(a); }
    private void addTrack(Map<String,JSONObject> map,Uri u,String name) {
        if(map.containsKey(u.toString())) return;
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
            JSONObject o=new JSONObject(); o.put("id",u.toString()); o.put("uri",u.toString()); o.put("title",title.isEmpty()?"Untitled":title); o.put("artist",artist);
            map.put(u.toString(),o);
        } catch(Exception ignored){}
    }
    private void sync() {
        worker.execute(()->{
            scanning=true;
            try {
                LinkedHashMap<String,JSONObject> tracks=trackMap(); JSONArray a=array(folders);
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
    public class Bridge {
        @JavascriptInterface public String library(){return library;}
        @JavascriptInterface public String folders(){return folders;}
        @JavascriptInterface public String state(){return state;}
        @JavascriptInterface public String telegram(){return telegram;}
        @JavascriptInterface public void importFiles(){runOnUiThread(()->choose(false));}
        @JavascriptInterface public void addFolder(){runOnUiThread(()->choose(true));}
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
