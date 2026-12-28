package com.laurent.recettes;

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
 * Cible de partage Android : « Partager → Recettes » depuis Chrome, Pinterest,
 * Instagram, la galerie… Le texte (lien) ou l'image partagé est transmis à
 * l'app web, qui lance l'import (même principe que My Recipe Box).
 */
@CapacitorPlugin(name = "SharePlugin")
public class SharePlugin extends Plugin {

    private JSObject pending = null;

    @Override
    public void load() {
        pending = readIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject data = readIntent(intent);
        if (data != null) {
            pending = null;
            notifyListeners("shared", data, true);
        }
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject out = pending != null ? pending : new JSObject();
        pending = null;
        call.resolve(out);
    }

    private JSObject readIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        JSObject data = new JSObject();
        String type = intent.getType() == null ? "" : intent.getType();
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (text != null) data.put("text", text);
        if (subject != null) data.put("subject", subject);
        if (type.startsWith("image/")) {
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            String img = readImage(uri, type);
            if (img != null) data.put("image", img);
        }
        // Consommé : une rotation d'écran ne relance pas l'import.
        intent.setAction(Intent.ACTION_MAIN);
        return data.length() > 0 ? data : null;
    }

    private String readImage(Uri uri, String type) {
        if (uri == null) return null;
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n, total = 0;
            while ((n = in.read(b)) > 0) {
                total += n;
                if (total > 15 * 1024 * 1024) return null;
                buf.write(b, 0, n);
            }
            return "data:" + type + ";base64," + Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }
}
