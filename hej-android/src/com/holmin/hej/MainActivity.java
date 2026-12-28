package com.holmin.hej;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;

public final class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        TextView text = new TextView(this);
        text.setText("Hej Samuel & Ebba");
        text.setTextSize(32);
        text.setGravity(Gravity.CENTER);
        setContentView(text);
    }
}
