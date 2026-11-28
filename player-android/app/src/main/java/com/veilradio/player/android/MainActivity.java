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
    private static final int FILES = 31, FOLDER = 32, ART = 34;
    private volatile File artworkDir;
    private volatile String artworkList = "[]";
    private boolean waitingOverlay;
    private String floatArt = "1", floatInk = "dark";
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
        prefs = getSharedPreferences("veilradio", MODE_PRIVATE);
        library = prefs.getString("library", "[]");
        folders = prefs.getString("folders", "[]");
        web = new WebView(this);
        setContentView(web);
        // The player should open even if the optional artwork storage cannot initialise.
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/user-art/", this::serveArtwork).build();
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (HOME.equals(url)) v.evaluateJavascript(
                    "Boolean(document.getElementById('nav') && document.getElementById('nav').children.length>=3)",
                    value -> android.util.Log.i("Veilradio", "Player UI mounted: " + value));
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
        if(request==ART) {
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
    private void immersive() {
        // Use the established window flags rather than accessing the insets
        // controller before the first window has attached on Android 14.
        try {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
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
        if (waitingOverlay) {
            waitingOverlay = false;
            if (Settings.canDrawOverlays(this)) launchFloating();
            else Toast.makeText(this,"Allow display over other apps to use floating mode.",Toast.LENGTH_LONG).show();
        } else if (FloatingPlayerService.isVisible()) {
            try { stopService(new Intent(this,FloatingPlayerService.class)); }
            catch (RuntimeException e) { android.util.Log.w("Veilradio", "Overlay cleanup unavailable", e); }
        }
    }
    private void requestFloating(String artwork, String ink) {
        floatArt = artwork; floatInk = ink;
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
            Intent i = new Intent(this,FloatingPlayerService.class).putExtra("art",floatArt).putExtra("ink",floatInk);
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
    public class Bridge {
        @JavascriptInterface public String customArt(){return artworkList;}
        @JavascriptInterface public void importArt(){runOnUiThread(()->chooseArtwork());}
        @JavascriptInterface public void deleteArt(String id){removeArtwork(id);}
        @JavascriptInterface public void floatPlayer(String art,String ink){runOnUiThread(()->requestFloating(art,ink));}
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
