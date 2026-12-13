// Only the reviewed blank pages of Rule 1106 (2026-01-23). Pin content as
// well as keys. Changes to the guide cannot include more archive material
// in the public build or silently substitute a different edition.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const reviewed = {
  doc_app_form: '11b1a4e2441005f2522e4e8d33d5ead42988d1423c0ffa41abdd5bdc54dc4182',
  doc_unified_application_form: '90d701ff68a84a97b25e383942918595c854a27f81d71ec8be957cc035725314',
  doc_id: '7e51e62de413aa409c8a1a9b5926b978b59726e77398a5691bd726c711dbeaae',
  doc_health: '0ac637bca9162a8dc6697e9c1ab9643ce0c41a704fd5b1c6397d88a728ce5fcb',
  doc_guarantee: 'e9c47ee563bfb4ed3a161abf05177485ce5925f87d7b41398041c42cc6290906',
  doc_address_change: 'fcc0da2726509fb252369b971a3c49553b1a5799e148760f45a42c2e84f1536a',
};

export function copyAnnexes(root, out) {
  const guides = JSON.parse(readFileSync(join(root, 'data/doc_guide.json'), 'utf8'));
  for (const [id, hash] of Object.entries(reviewed)) {
    const path = guides[id]?.image_url;
    if (!/^docs\/source-manuals\/law\/forms\/\d{2}_[가-힣0-9_A-Z-]+\.jpg$/.test(path))
      throw Error('Check the blank form reference for ' + id);
    const image = readFileSync(join(root, path));
    if (createHash('sha256').update(image).digest('hex') !== hash)
      throw Error('Review the blank form and edition for ' + id);
    const dest = join(out, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, image);
  }
}
