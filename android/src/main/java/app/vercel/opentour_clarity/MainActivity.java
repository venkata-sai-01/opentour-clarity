package app.vercel.opentour_clarity;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.net.Uri;
import android.os.Bundle;
import android.widget.*;
import android.view.Gravity;
import androidx.browser.customtabs.CustomTabsIntent;

public final class MainActivity extends Activity {
    private void open(String path) {
        try {
            new CustomTabsIntent.Builder().setShowTitle(true).build()
                .launchUrl(this, Uri.parse("https://opentour-clarity.vercel.app/"+path));
        } catch(ActivityNotFoundException e) {
            Toast.makeText(this,"Install a compatible browser to continue.",Toast.LENGTH_LONG).show();
        }
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        int inset=(int)(24*getResources().getDisplayMetrics().density);
        box.setPadding(inset,inset,inset,inset);
        box.setBackgroundColor(0xfff4f7f3);
        TextView title=new TextView(this);
        title.setText("OpenTour Clarity");
        title.setTextSize(28);
        title.setTextColor(0xff123e37);
        box.addView(title);
        TextView hint=new TextView(this);
        hint.setText("Compare, revise and export research papers. Each tool opens in your browser.");
        hint.setPadding(0,inset,0,inset);
        box.addView(hint);
        String[][] links={{"Review a paper","quick.html"},{"Try an example","quick.html?sample=trees"},{"Encrypted backups","vault.html"},{"Compare online","cloud.html"}};
        for(String[] entry:links){
            Button b=new Button(this);
            b.setText(entry[0]);
            b.setOnClickListener(v->open(entry[1]));
            box.addView(b,LinearLayout.LayoutParams.MATCH_PARENT,LinearLayout.LayoutParams.WRAP_CONTENT);
        }
        setContentView(box);
    }
}
