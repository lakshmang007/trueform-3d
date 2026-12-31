package io.github.lakshmang007.expensetracker;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Holds an image shared to the app from Android's share sheet (a receipt photo from the
 * gallery or a chat) until the web app asks for it with take().
 */
@CapacitorPlugin(name = "SharedReceipt")
public class SharedReceiptPlugin extends Plugin {

    private static final long MAX_BYTES = 15L * 1024 * 1024;
    private static Uri pending;

    /** Keeps the image from a share intent, if the intent is one. */
    static void offer(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type == null || !type.startsWith("image/")) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri != null) pending = uri;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        offer(intent);
        if (pending != null) notifyListeners("shared", new JSObject());
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject result = new JSObject();
        Uri uri = pending;
        pending = null;
        if (uri == null) {
            call.resolve(result);
            return;
        }
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IllegalStateException("No image data");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            long total = 0;
            while ((read = in.read(buffer)) > 0) {
                total += read;
                if (total > MAX_BYTES) throw new IllegalStateException("The image is too large");
                out.write(buffer, 0, read);
            }
            String type = getContext().getContentResolver().getType(uri);
            result.put("dataUrl", "data:" + (type != null ? type : "image/jpeg") + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Couldn't read the shared image", e);
        }
    }
}
