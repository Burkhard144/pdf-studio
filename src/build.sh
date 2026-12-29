#!/bin/sh
# Baut index.html aus den Teilen in src/ (Aufruf im Hauptordner: sh src/build.sh)
cd "$(dirname "$0")"
{ cat head.html; cat body.html; echo '<script>'; cat fonts.js; echo '</script>'; echo '<script type="module">'; cat app.js; echo '</script>'; echo '</body></html>'; } > ../index.html
echo "index.html erstellt"
