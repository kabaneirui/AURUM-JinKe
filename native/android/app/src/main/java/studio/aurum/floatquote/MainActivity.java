package studio.aurum.floatquote;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.*;

public class MainActivity extends Activity {
    private Button start; private boolean awaiting;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state); awaiting=state!=null && state.getBoolean("awaiting");
        LinearLayout page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setGravity(Gravity.CENTER_VERTICAL);int p=(int)(26*getResources().getDisplayMetrics().density);page.setPadding(p,p,p,p);page.setBackgroundColor(Color.rgb(25,28,32));setContentView(page);
        TextView title=new TextView(this);title.setText("金刻  /  AURUM");title.setTextSize(27);title.setTextColor(0xfff3cc82);page.addView(title);
        TextView note=new TextView(this);note.setText("让现货黄金报价浮在其他应用上方。\n\n拖动小金块可移动，长按报价看分时走势和日、周、月 K 线。点右侧调节图标切换币种和盎司 / 克。首次使用需要允许“显示在其他应用的上层”。");note.setTextSize(16);note.setPadding(0,p,0,p);page.addView(note);
        start=new Button(this);page.addView(start);start.setOnClickListener(v->{if(Settings.canDrawOverlays(this)) launch();else{awaiting=true;try{startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));}catch(android.content.ActivityNotFoundException e){awaiting=false;Toast.makeText(this,"请在系统设置中手动授予悬浮窗权限",Toast.LENGTH_LONG).show();}}});
    }
    @Override public void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);out.putBoolean("awaiting",awaiting);}
    @Override public void onResume(){super.onResume();boolean allowed=Settings.canDrawOverlays(this);start.setText(allowed?"打开悬浮窗":"前往授权");if(awaiting){awaiting=false;if(allowed)launch();}}
    private void launch(){startForegroundService(new Intent(this,QuoteService.class));finish();}
}
