package dev.starborn.companion;

import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/** Only companion replies are submitted. Keep one utterance active on the UI thread. */
@CapacitorPlugin(name = "StarVoice")
public class StarVoicePlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech engine;
    private PluginCall active;
    private boolean ready;
    private int generation;
    private final Runnable timeout = () -> {
        if (!ready) shutdown();
        finish(false);
    };

    @PluginMethod
    public void speak(PluginCall call) {
        main.post(() -> {
            finish(true);
            active = call;
            main.postDelayed(timeout, 5000);
            try {
                if (ready) play();
                else if (engine == null) {
                    int token = ++generation;
                    engine = new TextToSpeech(getContext().getApplicationContext(),
                        status -> main.post(() -> initialise(token, status)));
                }
            } catch (RuntimeException ex) { finish(false); }
        });
    }

    private void initialise(int token, int status) {
        if (generation != token) return;
        try {
            if (status == TextToSpeech.SUCCESS && engine.setLanguage(Locale.ENGLISH) >= 0) {
                Voice voice = engine.getVoice();
                if (voice == null || voice.isNetworkConnectionRequired()) {
                    voice = null;
                    for (Voice candidate : engine.getVoices()) {
                        if (!candidate.isNetworkConnectionRequired() && "en".equals(candidate.getLocale().getLanguage())) {
                            voice = candidate;
                            break;
                        }
                    }
                }
                if (voice != null && engine.setVoice(voice) == TextToSpeech.SUCCESS) {
                    engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        public void onStart(String id) {
                            main.post(() -> {
                                if (!matches(id)) return;
                                main.removeCallbacks(timeout);
                                main.postDelayed(timeout, 60000);
                                JSObject event = new JSObject();
                                event.put("id", id);
                                notifyListeners("started", event);
                            });
                        }
                        public void onDone(String id) { main.post(() -> { if (matches(id)) finish(true); }); }
                        public void onError(String id) { main.post(() -> { if (matches(id)) finish(false); }); }
                    });
                    ready = true;
                    if (active != null) play();
                    return;
                }
            }
        } catch (RuntimeException ignored) { /* An unavailable engine uses the web fallback. */ }
        shutdown();
        finish(false);
    }

    private boolean matches(String id) {
        return active != null && id.equals(active.getString("id"));
    }

    private void play() {
        engine.setPitch(active.getFloat("pitch", 1f));
        engine.setSpeechRate(active.getFloat("rate", 1f));
        if (engine.speak(active.getString("text"), TextToSpeech.QUEUE_FLUSH, null,
                active.getString("id")) != TextToSpeech.SUCCESS) finish(false);
    }

    private void finish(boolean ok) {
        main.removeCallbacks(timeout);
        if (active == null) return;
        PluginCall call = active;
        active = null;
        if (ready) engine.stop();
        if (ok) call.resolve();
        else call.reject("Device voice unavailable");
    }

    private void shutdown() {
        generation++;
        ready = false;
        if (engine != null) engine.shutdown();
        engine = null;
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> { finish(true); call.resolve(); });
    }

    @Override protected void handleOnPause() { finish(true); }
    @Override protected void handleOnDestroy() { finish(true); shutdown(); }
}
