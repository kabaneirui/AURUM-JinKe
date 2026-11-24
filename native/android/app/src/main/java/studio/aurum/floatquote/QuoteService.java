package studio.aurum.floatquote;

import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.*;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.*;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;

public class QuoteService extends Service {
    private static final String ORIGIN="https://aurum.local/", CHANNEL="gold_quote";
    private WindowManager wm; private WindowManager.LayoutParams lp; private WebView web;
    private final Handler ui=new Handler(Looper.getMainLooper()); private final ExecutorService io=Executors.newFixedThreadPool(2);
    private String view="quote";private boolean dragging;private int left,top,quoteX,quoteY;private float downX,downY;
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent!=null&&"STOP".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
        NotificationManager nm=getSystemService(NotificationManager.class);nm.createNotificationChannel(new NotificationChannel(CHANNEL,"黄金悬浮窗",NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,QuoteService.class).setAction("STOP"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.aurum).setContentTitle("金刻 · 黄金悬浮窗").setContentText("长按报价查看分时与 K 线").setOngoing(true).addAction(new Notification.Action.Builder(null,"关闭悬浮窗",stop).build()).build();startForeground(1,n);
        if(!Settings.canDrawOverlays(this)){stopSelf();return START_NOT_STICKY;}if(web==null){try{attach();}catch(RuntimeException e){stopSelf();}}return START_NOT_STICKY;
    }
    private int dp(int n){return Math.round(getResources().getDisplayMetrics().density*n);}
    @SuppressWarnings("SetJavaScriptEnabled") private void attach(){
        wm=(WindowManager)getSystemService(WINDOW_SERVICE);lp=new WindowManager.LayoutParams(dp(222),dp(56),WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        lp.gravity=Gravity.TOP|Gravity.LEFT;lp.x=getPreferences().getInt("x",dp(12));lp.y=getPreferences().getInt("y",dp(75));
        web=new WebView(this);web.setBackgroundColor(Color.TRANSPARENT);web.setVerticalScrollBarEnabled(false);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){String u=req.getUrl().toString();if(!u.startsWith(ORIGIN))return null;String file=u.substring(ORIGIN.length());
                if(file.matches("index\\.html|app\\.js|market\\.js|intraday\\.js|style\\.css"))try{return new WebResourceResponse(file.endsWith("html")?"text/html":file.endsWith("js")?"application/javascript":"text/css","UTF-8",getAssets().open(file));}catch(IOException ignored){}
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,null);}
        });
        web.addJavascriptInterface(new Object(){@JavascriptInterface public void postMessage(String payload){ui.post(()->message(payload));}},"AurumAndroid");
        web.setOnTouchListener((v,e)->{switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:dragging=view.equals("quote") ? e.getX()<dp(50) : (e.getY()<dp(46)&&e.getX()<lp.width-dp(111));if(dragging){left=lp.x;top=lp.y;downX=e.getRawX();downY=e.getRawY();}break;
            case MotionEvent.ACTION_MOVE:if(dragging){lp.x=left+Math.round(e.getRawX()-downX);lp.y=top+Math.round(e.getRawY()-downY);fit();wm.updateViewLayout(web,lp);}break;
            case MotionEvent.ACTION_CANCEL:case MotionEvent.ACTION_UP:if(dragging){dragging=false;if(view.equals("quote"))getPreferences().edit().putInt("x",lp.x).putInt("y",lp.y).apply();return true;}break;
        }return dragging;});fit();wm.addView(web,lp);web.loadUrl(ORIGIN+"index.html");
    }
    private SharedPreferences getPreferences(){return getSharedPreferences("position",MODE_PRIVATE);}
    private void fit(){DisplayMetrics m=new DisplayMetrics();wm.getDefaultDisplay().getMetrics(m);int width=view.equals("chart")?390:view.equals("settings")?355:222,height=view.equals("chart")?445:view.equals("settings")?492:56;lp.width=Math.min(dp(width),m.widthPixels);lp.height=Math.min(dp(height),m.heightPixels);lp.x=Math.max(0,Math.min(lp.x,m.widthPixels-lp.width));lp.y=Math.max(0,Math.min(lp.y,m.heightPixels-lp.height));}
    @Override public void onConfigurationChanged(Configuration config){super.onConfigurationChanged(config);if(web!=null&&web.isAttachedToWindow()){fit();wm.updateViewLayout(web,lp);}}
    private void message(String payload){if(web==null)return;try{JSONObject msg=new JSONObject(payload);switch(msg.getString("type")){
        case "view":String next=msg.optString("view");if(next.matches("quote|chart|settings")){if(view.equals("quote")){quoteX=lp.x;quoteY=lp.y;}else if(next.equals("quote")){lp.x=quoteX;lp.y=quoteY;}view=next;fit();wm.updateViewLayout(web,lp);}break;
        case "exit":stopSelf();break;
        case "minutes":
        case "fx":String url=msg.getString("type").equals("fx") ? "https://www.boc.cn/sourcedb/whpj/" : "https://stock2.finance.sina.com.cn/futures/api/openapi.php/GlobalFuturesService.getGlobalFuturesMinLine?symbol=XAU";int id=msg.getInt("id");io.submit(()->{String html="";HttpURLConnection c=null;try{c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(7000);c.setReadTimeout(7000);try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){StringBuilder b=new StringBuilder();String line;while((line=r.readLine())!=null&&b.length()<500000)b.append(line).append('\n');html=b.toString();}}catch(IOException ignored){}finally{if(c!=null)c.disconnect();}String script="window.aurumReply("+id+","+JSONObject.quote(html)+")";ui.post(()->{if(web!=null)web.evaluateJavascript(script,null);});});break;
        }}catch(org.json.JSONException ignored){} }
    @Override public void onDestroy(){if(web!=null){if(web.isAttachedToWindow())wm.removeView(web);web.removeJavascriptInterface("AurumAndroid");web.destroy();web=null;}io.shutdownNow();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
