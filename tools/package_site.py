"""Build the one-file page and a ZIP of the editable static site."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

site=Path(__file__).resolve().parent.parent
out=site.parent
data=(site/'assets/clover-data.js').read_text(encoding='utf-8')
payload=json.loads(data.split('window.CLOVER_ART=',1)[1].strip().rstrip(';'))
html=(site/'index.html').read_text(encoding='utf-8')
css=(site/'styles.css').read_text(encoding='utf-8')
js=(site/'clover.js').read_text(encoding='utf-8')
html=html.replace('<link rel="stylesheet" href="styles.css">','<style>\n'+css+'\n</style>')
html=html.replace('  <script defer src="assets/clover-data.js"></script>\n','')
html=html.replace('  <script defer src="clover.js"></script>\n','')
html=html.replace('src="assets/clover-poster.png"','src="'+payload['fallback']+'"')
# Keep the original personal-use terms in the single-file delivery too.
terms=(site/'licenses/JIN2-LICENSE.txt').read_text(encoding='utf-8')
license_note='<!-- Original clover artwork and derived model: JIN2 (@jin_22ee), 2026.\n'+terms+'\nSource: https://github.com/JIN2-ASCII/-JIN2-ASCII/tree/main/GOOD-LUCK\n-->'
html=html.replace('<body>','<body>\n'+license_note)
html=html.replace('</body>','<script>\n'+data+'\n</script>\n<script>\n'+js+'\n</script>\n</body>')
onefile=out/'good-luck.html'
onefile.write_text(html,encoding='utf-8')
archive=out/'good-luck-website.zip'
with ZipFile(archive,'w',ZIP_DEFLATED) as z:
    for file in sorted(site.rglob('*')):
        if file.is_file() and '__pycache__' not in file.parts:
            z.write(file,Path('good-luck-site')/file.relative_to(site))
with ZipFile(archive) as z:
    assert z.testzip() is None
print('One-file page:',onefile,onefile.stat().st_size,'bytes')
print('Editable site:',archive,archive.stat().st_size,'bytes')
