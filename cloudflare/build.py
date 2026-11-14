"""Package original public assets and the original data for Workers; no dependencies."""
import json, shutil
from pathlib import Path
root=Path(__file__).resolve().parent.parent
out=root/'dist'
if out.exists():shutil.rmtree(out)
(out/'static').mkdir(parents=True)
shutil.copytree(root/'app/static',out/'static',dirs_exist_ok=True)
shutil.copy2(root/'app/static/index.html',out/'index.html')
shutil.copy2(root/'ASSET_ATTRIBUTION.md',out/'ASSET_ATTRIBUTION.md')
foods=json.loads((root/'data/foods.json').read_text())
geojson=json.loads((root/'data/states.geojson').read_text())
(root/'cloudflare/catalog.mjs').write_text('export const foods='+json.dumps(foods,ensure_ascii=False)+';\nexport const geojson='+json.dumps(geojson,ensure_ascii=False)+';\n')
print(f'Packaged {len(foods)} rounds and {len(geojson["features"])} regions.')
