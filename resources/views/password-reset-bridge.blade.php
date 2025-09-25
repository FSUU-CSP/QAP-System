<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Password Reset</title>
  </head>
  <body>
    <script>
      (function(){
        try {
          const params = new URLSearchParams(window.location.search);
          const token = params.get('token');
          const email = params.get('email');
          if (token && email) {
            try {
              const ch = new BroadcastChannel('password-reset');
              ch.postMessage({ type: 'reset-token', token, email });
              ch.close();
            } catch (e) {}
            try {
              localStorage.setItem('password-reset', JSON.stringify({ token, email, ts: Date.now() }));
            } catch (e) {}
          }
        } catch (e) {}
        // Close the window/tab if possible, otherwise redirect to root
        setTimeout(function(){
          if (window.close) window.close();
          window.location.replace('/login');
        }, 200);
      })();
    </script>
    <noscript>Password reset link confirmed. You may close this window.</noscript>
  </body>
  </html>


