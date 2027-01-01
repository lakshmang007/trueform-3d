package io.github.lakshmang007.expensetracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedReceiptPlugin.class);
        super.onCreate(savedInstanceState);
        // Opened from the share sheet with a receipt photo.
        SharedReceiptPlugin.offer(getIntent());
    }
}
