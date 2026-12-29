package com.uzhavarlink.storefront;

import android.app.Activity;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import android.webkit.WebView;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseException;
import com.google.firebase.auth.*;
import java.util.Collections;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

final class FirebasePhone {
    private final Activity activity;
    private String verificationId;
    private String phone;
    private PhoneAuthCredential automaticCredential;
    private PhoneAuthProvider.ForceResendingToken resendToken;
    private int attempt;

    static void attach(Activity activity, WebView web, String origin) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        FirebasePhone bridge = new FirebasePhone(activity);
        WebViewCompat.addWebMessageListener(web, "UzhavarPhone", Collections.singleton(origin),
            (view, message, source, mainFrame, reply) -> {
                if (mainFrame) bridge.handle(message.getData(), reply);
            });
    }

    private FirebasePhone(Activity activity) {
        this.activity = activity;
    }

    private void handle(String message, JavaScriptReplyProxy reply) {
        String id = "";
        try {
            JSONObject request = new JSONObject(message);
            id = request.getString("id");
            String requestId = id;
            String action = request.getString("action");
            boolean available = !FirebaseApp.getApps(activity).isEmpty();
            if ("available".equals(action)) {
                respond(reply, id, available, null);
                return;
            }
            if (!available && ("session".equals(action) || "logout".equals(action))) {
                respond(reply, id, null, null);
                return;
            }
            if (!available) {
                respond(reply, id, null, "auth/operation-not-allowed");
                return;
            }
            FirebaseAuth auth = FirebaseAuth.getInstance();
            FirebaseUser user = auth.getCurrentUser();
            switch (action) {
                case "send":
                    send(auth, request.getString("phone"), request.optString("lang"), reply, id);
                    break;
                case "verify":
                    verify(auth, request.getString("phone"), request.getString("code"), reply, id);
                    break;
                case "session":
                    respond(reply, id, user == null ? null : user.getUid(), null);
                    break;
                case "profile":
                    if (user == null) {
                        respond(reply, id, null, "auth/requires-recent-login");
                        break;
                    }
                    String displayName = request.getString("profile");
                    if (displayName.length() > 512) throw new IllegalArgumentException();
                    user.updateProfile(new UserProfileChangeRequest.Builder().setDisplayName(displayName).build())
                        .addOnCompleteListener(task -> respond(reply, requestId, null,
                            task.isSuccessful() ? null : errorCode(task.getException())));
                    break;
                case "logout":
                    auth.signOut();
                    respond(reply, id, null, null);
                    break;
                default:
                    respond(reply, id, null, "auth/internal-error");
            }
        } catch (JSONException | RuntimeException error) {
            respond(reply, id, null, errorCode(error));
        }
    }

    private void send(FirebaseAuth auth, String number, String lang, JavaScriptReplyProxy reply, String id) {
        if (!number.matches("\\+91[6-9][0-9]{9}")) {
            respond(reply, id, null, "auth/invalid-phone-number");
            return;
        }
        auth.signOut();
        auth.setLanguageCode("ta".equals(lang) ? "ta" : "en");
        boolean resend = number.equals(phone) && resendToken != null;
        phone = number;
        verificationId = null;
        automaticCredential = null;
        if (!resend) resendToken = null;
        int generation = ++attempt;
        PhoneAuthOptions.Builder builder = PhoneAuthOptions.newBuilder(auth)
            .setActivity(activity).setPhoneNumber(number).setTimeout(60L, TimeUnit.SECONDS)
            .setCallbacks(new PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                @Override public void onCodeSent(String code, PhoneAuthProvider.ForceResendingToken token) {
                    if (generation != attempt) return;
                    verificationId = code;
                    resendToken = token;
                    respond(reply, id, false, null);
                }
                @Override public void onVerificationCompleted(PhoneAuthCredential credential) {
                    if (generation != attempt) return;
                    automaticCredential = credential;
                    if (verificationId == null) respond(reply, id, true, null);
                }
                @Override public void onVerificationFailed(FirebaseException error) {
                    if (generation == attempt) respond(reply, id, null, errorCode(error));
                }
            });
        if (resend) builder.setForceResendingToken(resendToken);
        try {
            PhoneAuthProvider.verifyPhoneNumber(builder.build());
        } catch (Throwable error) {
            respond(reply, id, null, errorCode(error));
        }
    }

    private void verify(FirebaseAuth auth, String number, String code, JavaScriptReplyProxy reply, String id) {
        if (!number.equals(phone) || (automaticCredential == null &&
                (verificationId == null || !code.matches("[0-9]{6}")))) {
            respond(reply, id, null, "auth/invalid-verification-code");
            return;
        }
        PhoneAuthCredential credential = automaticCredential != null ? automaticCredential
            : PhoneAuthProvider.getCredential(verificationId, code);
        int generation = attempt;
        auth.signInWithCredential(credential).addOnCompleteListener(task -> {
            if (!task.isSuccessful()) {
                respond(reply, id, null, errorCode(task.getException()));
                return;
            }
            FirebaseUser user = task.getResult().getUser();
            if (generation != attempt || user == null || !number.equals(user.getPhoneNumber())) {
                auth.signOut();
                respond(reply, id, null, "auth/invalid-verification-code");
                return;
            }
            automaticCredential = null;
            verificationId = null;
            resendToken = null;
            user.getIdToken(false).addOnCompleteListener(tokenTask -> {
                if (!tokenTask.isSuccessful() || tokenTask.getResult() == null) {
                    respond(reply, id, null, errorCode(tokenTask.getException()));
                    return;
                }
                JSONObject identity = new JSONObject();
                try {
                    identity.put("uid", user.getUid());
                    identity.put("phoneNumber", user.getPhoneNumber());
                    identity.put("displayName", user.getDisplayName());
                    identity.put("email", user.getEmail());
                    identity.put("idToken", tokenTask.getResult().getToken());
                    respond(reply, id, identity, null);
                } catch (JSONException error) {
                    respond(reply, id, null, "auth/internal-error");
                }
            });
        });
    }

    private static String errorCode(Throwable error) {
        if (error instanceof FirebaseAuthException) {
            String code = ((FirebaseAuthException) error).getErrorCode();
            return "auth/" + code.replaceFirst("^ERROR_", "").toLowerCase(java.util.Locale.ROOT).replace('_', '-');
        }
        return "auth/network-request-failed";
    }

    private static void respond(JavaScriptReplyProxy reply, String id, Object value, String code) {
        try {
            JSONObject result = new JSONObject().put("id", id).put("value", value == null ? JSONObject.NULL : value);
            if (code != null) result.put("code", code);
            reply.postMessage(result.toString());
        } catch (JSONException | IllegalStateException ignored) {
            // The originating page may have closed during verification.
        }
    }
}
