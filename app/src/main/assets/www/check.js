// Läuft auch in sehr alten WebViews und erklärt, warum die App dort leer bliebe.
window.setTimeout(function () {
  if (document.querySelector('#nav button')) return;
  document.getElementById('view').innerHTML = '<section class="card empty"><h2>Ein Android-Baustein ist zu alt</h2><p>Bitte aktualisiere im Play Store „Android System WebView“ und „Google Chrome“. Danach startet die App.</p></section>';
}, 5000);
