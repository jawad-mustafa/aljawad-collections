// Where admin-uploaded product images are saved.
// - Supabase Storage when SUPABASE_URL and SUPABASE_SERVICE_KEY are set (needed on cloud hosts,
//   because their disks are wiped on every restart)
// - the local backend/uploads folder otherwise
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const BUCKET = process.env.SUPABASE_BUCKET || 'product-images';
let supabase = null;

if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
  const { createClient } = require('@supabase/supabase-js');
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });
}

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/avif': '.avif' };

/** Saves an uploaded file (multer memory file) and returns its public URL */
async function saveImage(file) {
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${EXT[file.mimetype] || '.jpg'}`;

  if (supabase) {
    const { error } = await supabase.storage.from(BUCKET).upload(name, file.buffer, {
      contentType: file.mimetype,
      cacheControl: '604800',
      upsert: false,
    });
    if (error) {
      const err = new Error(`Image upload to Supabase failed: ${error.message}`);
      err.status = 502;
      throw err;
    }
    return supabase.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
  }

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}

module.exports = { saveImage, usingSupabase: () => Boolean(supabase), UPLOAD_DIR };
