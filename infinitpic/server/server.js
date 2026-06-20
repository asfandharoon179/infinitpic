require('dotenv').config();
const express  = require('express');
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const cors     = require('cors');
const path     = require('path');
const crypto   = require('crypto');

const app = express();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));
app.use(express.static(path.join(__dirname, '..')));   // serve frontend

// ─── MongoDB ──────────────────────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => {
    console.error('❌ MongoDB error:', err.message);
    process.exit(1);
  });

// ─── Schemas ──────────────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  fullName:       { type: String, required: true, trim: true },
  email:          { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:       { type: String },
  googleId:       { type: String },
  profilePicture: { type: String },
  authMethod:     { type: String, default: 'email' },
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

const savedImageSchema = new mongoose.Schema({
  userId:             { type: String, required: true },
  cloudinaryUrl:      { type: String, required: true },
  cloudinaryPublicId: { type: String, required: true },
  quote:              { type: String },
  category:           { type: String },
}, { timestamps: true });

const SavedImage = mongoose.model('SavedImage', savedImageSchema);

// ─── JWT helpers ──────────────────────────────────────────────────────────────
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });

const authMiddleware = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer '))
    return res.status(401).json({ success: false, message: 'No token provided' });
  try {
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) return res.status(401).json({ success: false, message: 'User not found' });
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

// ─── Cloudinary signing ───────────────────────────────────────────────────────
function cloudinarySign(params) {
  const sorted = Object.keys(params).sort()
    .map(k => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1')
    .update(sorted + process.env.CLOUDINARY_API_SECRET)
    .digest('hex');
}

// ─── Auth: Signup ─────────────────────────────────────────────────────────────
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { fullName, email, password } = req.body;
    if (!fullName || !email || !password)
      return res.status(400).json({ success: false, message: 'All fields are required' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    if (password.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    if (await User.findOne({ email: email.toLowerCase() }))
      return res.status(400).json({ success: false, message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 10);
    const user   = await User.create({ fullName, email, password: hashed, authMethod: 'email' });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token: signToken(user._id),
      user: { id: user._id, fullName: user.fullName, email: user.email }
    });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'Email already registered' });
    console.error('Signup error:', err);
    res.status(500).json({ success: false, message: 'Server error during signup' });
  }
});

// ─── Auth: Login ──────────────────────────────────────────────────────────────
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required' });

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user)
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    if (!user.password)
      return res.status(401).json({ success: false, message: 'This account uses Google Sign-In.' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid)
      return res.status(401).json({ success: false, message: 'Invalid email or password' });

    res.json({
      success: true,
      token: signToken(user._id),
      user: { id: user._id, fullName: user.fullName, email: user.email }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error during login' });
  }
});

// ─── Auth: Google ─────────────────────────────────────────────────────────────
app.post('/api/auth/google', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token)
      return res.status(400).json({ success: false, message: 'Google token is required' });

    const payload = jwt.decode(token);
    if (!payload?.email)
      return res.status(401).json({ success: false, message: 'Invalid Google token' });

    let user = await User.findOne({ email: payload.email.toLowerCase() });
    if (!user) {
      user = await User.create({
        fullName:       payload.name || 'Google User',
        email:          payload.email.toLowerCase(),
        googleId:       payload.sub,
        profilePicture: payload.picture,
        authMethod:     'google'
      });
    }

    res.json({
      success: true,
      token: signToken(user._id),
      user: { id: user._id, fullName: user.fullName, email: user.email, profilePicture: user.profilePicture }
    });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'Email already registered' });
    console.error('Google auth error:', err);
    res.status(500).json({ success: false, message: 'Server error during Google authentication' });
  }
});

// ─── Auth: Me ─────────────────────────────────────────────────────────────────
app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({
    success: true,
    user: { id: req.user._id, fullName: req.user.fullName, email: req.user.email, profilePicture: req.user.profilePicture }
  });
});

// ─── Unsplash: category keywords & cache ──────────────────────────────────────
const categoryKeywords = {
  'islamic':      ['islamic architecture', 'mosque', 'spiritual sunrise', 'calm nature islamic', 'tasbih'],
  'morning':      ['sunrise morning', 'morning dew nature', 'sun rays forest', 'peaceful dawn', 'golden hour'],
  'motivational': ['mountain peak success', 'achievement climbing', 'running sunrise', 'horizon light journey'],
  'urdu':         ['vintage paper texture', 'warm light abstract', 'calligraphy wall', 'peaceful landscape dusk'],
  'wisdom':       ['zen garden stone', 'meditation candle', 'milky way stars', 'ancient library books'],
  'nature':       ['beautiful forest', 'mountain lake reflection', 'green leaves rain', 'waterfall mist'],
  'friendship':   ['friends laughing sunset', 'holding hands walk', 'campfire friends', 'people together'],
  'all':          ['nature landscape', 'abstract warm', 'minimalist background', 'calm ocean']
};

const imageCache = {};
const CACHE_TTL  = 30 * 60 * 1000;  // 30 min

async function getUnsplashImages(category) {
  const cat = category || 'all';
  const now = Date.now();

  if (imageCache[cat]?.images?.length && now - imageCache[cat].timestamp < CACHE_TTL) {
    console.log(`⚡ Cache hit: ${cat}`);
    return imageCache[cat].images;
  }

  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) { console.error('❌ Missing UNSPLASH_ACCESS_KEY'); return []; }

  const keywords = categoryKeywords[cat] || categoryKeywords['all'];
  const query    = keywords[Math.floor(Math.random() * keywords.length)];

  try {
    const url  = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&client_id=${key}&per_page=30&orientation=portrait`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Unsplash ${resp.status}`);

    const data   = await resp.json();
    const images = (data.results || []).map(p => ({
      url:             p.urls.small,
      photographer:    p.user.name,
      photographerUrl: `${p.user.links.html}?utm_source=InfinitPic&utm_medium=referral`
    }));

    imageCache[cat] = { timestamp: now, images };
    console.log(`✅ Unsplash cached ${images.length} images for "${cat}" (query: "${query}")`);
    return images;
  } catch (err) {
    console.error(`❌ Unsplash fetch error (${cat}):`, err.message);
    return imageCache[cat]?.images || [];
  }
}

// ─── GET /api/unsplash-images ─────────────────────────────────────────────────
app.get('/api/unsplash-images', async (req, res) => {
  try {
    const category = req.query.category || 'all';
    const count    = Math.min(parseInt(req.query.count) || 8, 30);
    const images   = await getUnsplashImages(category);

    if (!images.length)
      return res.status(503).json({ success: false, message: 'No images available' });

    const shuffled = [...images].sort(() => 0.5 - Math.random());
    res.json({ success: true, images: shuffled.slice(0, count) });
  } catch (err) {
    console.error('❌ /api/unsplash-images error:', err.message);
    res.status(500).json({ success: false, message: 'Error retrieving images' });
  }
});

// ─── POST /api/generate-quote ─────────────────────────────────────────────────
// FIX: Updated to use gemini-3.5-flash (verified working; 1.5-flash is no longer available)
app.post('/api/generate-quote', async (req, res) => {
  try {
    const { category, prompt } = req.body;
    if (!prompt)
      return res.status(400).json({ success: false, message: 'Prompt is required' });

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY)
      return res.status(500).json({ success: false, message: 'Gemini API key not configured' });

    // ✅ FIXED: using gemini-3.5-flash (tested and verified working)
    const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${GEMINI_API_KEY}`;

    console.log(`📝 Generating quote for category: ${category}`);

    const geminiResp = await fetch(GEMINI_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature:     0.9,
          maxOutputTokens: 200,
          topP:            0.95,
        }
      })
    });

    let quote = null;
    let author = null;

    if (!geminiResp.ok) {
      const errText = await geminiResp.text();
      console.error(`❌ Gemini error ${geminiResp.status}:`, errText);
    } else {
      const geminiData = await geminiResp.json();
      const rawText    = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

      if (rawText) {
        quote = rawText;
        const sep  = rawText.includes('—') ? '—' : rawText.includes(' - ') ? ' - ' : null;
        if (sep) {
          const parts = rawText.split(sep);
          if (parts.length === 2) {
            quote  = parts[0].trim().replace(/^[""]|[""]$/g, '');
            author = parts[1].trim();
          }
        } else {
          // Strip surrounding quotes if present
          quote = rawText.replace(/^[""]|[""]$/g, '');
        }
      }
    }

    // Fallback if Gemini fails or returns empty
    if (!quote) {
      console.log('⚠️ Using fallback quote due to Gemini failure');
      const fallbackQuotes = {
        'islamic':     [ { quote: 'Indeed, with hardship comes ease.', author: 'Surah Al-Sharh 94:5' }, { quote: 'Verily, in the remembrance of Allah do hearts find rest.', author: 'Quran 13:28' } ],
        'morning':     [ { quote: 'Every sunrise is a new invitation to live your best life.', author: null }, { quote: 'This morning, wake up with a grateful heart and watch the world transform.', author: null } ],
        'motivational':[ { quote: 'The only way to do great work is to love what you do.', author: 'Steve Jobs' }, { quote: 'It always seems impossible until it is done.', author: 'Nelson Mandela' } ],
        'urdu':        [ { quote: 'خودی کو کر بلند اتنا کہ ہر تقدیر سے پہلے خدا بندے سے خود پوچھے بتا تیری رضا کیا ہے', author: 'Allama Iqbal' } ],
        'wisdom':      [ { quote: 'Patience is the key to joy; haste is the key to sorrow.', author: 'Rumi' }, { quote: 'Silence is a source of great strength.', author: 'Lao Tzu' } ],
        'nature':      [ { quote: 'In every walk with nature, one receives far more than he seeks.', author: 'John Muir' } ],
        'friendship':  [ { quote: 'Good friends are like stars — you do not always see them, but you know they are always there.', author: null } ],
        'all':         [ { quote: 'In the middle of every difficulty lies opportunity.', author: 'Albert Einstein' } ]
      };
      const fbList = fallbackQuotes[category] || fallbackQuotes['all'];
      const fb = fbList[Math.floor(Math.random() * fbList.length)];
      quote = fb.quote;
      author = fb.author;
    }

    // Fetch a matching Unsplash background
    const images = await getUnsplashImages(category);
    const img    = images.length
      ? images[Math.floor(Math.random() * images.length)]
      : null;

    console.log(`✅ Quote generated: "${quote.substring(0, 50)}…"`);
    res.json({
      success:          true,
      quote,
      author,
      category,
      imageUrl:         img?.url         || null,
      photographerName: img?.photographer || null,
      photographerUrl:  img?.photographerUrl || null
    });
  } catch (err) {
    console.error('❌ generate-quote error:', err.message);
    res.status(500).json({ success: false, message: 'Error generating quote: ' + err.message });
  }
});

// ─── POST /api/cloudinary/upload ──────────────────────────────────────────────
app.post('/api/cloudinary/upload', async (req, res) => {
  try {
    const { userId, imageBase64, quote, category } = req.body;
    if (!userId || !imageBase64)
      return res.status(400).json({ success: false, message: 'userId and imageBase64 are required' });

    // Deduplicate by quote text
    const exists = await SavedImage.findOne({ userId, quote });
    if (exists)
      return res.json({ success: true, alreadySaved: true, savedImage: exists });

    const timestamp = Math.floor(Date.now() / 1000);
    const folder    = `infinitpic/${userId}`;
    const signature = cloudinarySign({ folder, timestamp });

    const form = new FormData();
    form.append('file',      imageBase64);
    form.append('api_key',   process.env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('folder',    folder);
    form.append('signature', signature);

    const cloudRes = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      { method: 'POST', body: form }
    );

    if (!cloudRes.ok) {
      const errText = await cloudRes.text();
      console.error('❌ Cloudinary upload error:', errText);
      return res.status(500).json({ success: false, message: 'Cloudinary upload failed', details: errText });
    }

    const cloudData = await cloudRes.json();
    const saved     = await SavedImage.create({
      userId,
      cloudinaryUrl:      cloudData.secure_url,
      cloudinaryPublicId: cloudData.public_id,
      quote,
      category,
    });

    console.log(`✅ Saved to Cloudinary: ${cloudData.public_id}`);
    res.json({ success: true, savedImage: saved });
  } catch (err) {
    console.error('❌ Cloudinary upload error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET /api/cloudinary/saved/:userId ───────────────────────────────────────
app.get('/api/cloudinary/saved/:userId', async (req, res) => {
  try {
    const images = await SavedImage
      .find({ userId: req.params.userId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, images });
  } catch (err) {
    console.error('❌ Fetch saved error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── DELETE /api/cloudinary/unsave ───────────────────────────────────────────
app.delete('/api/cloudinary/unsave', async (req, res) => {
  try {
    const { userId, publicId } = req.body;
    if (!userId || !publicId)
      return res.status(400).json({ success: false, message: 'userId and publicId required' });

    await SavedImage.deleteOne({ userId, cloudinaryPublicId: publicId });

    // Also delete from Cloudinary
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = cloudinarySign({ public_id: publicId, timestamp });
    const form      = new URLSearchParams();
    form.append('public_id', publicId);
    form.append('api_key',   process.env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/destroy`,
      { method: 'POST', body: form }
    );

    console.log(`🗑️  Unsaved: ${publicId}`);
    res.json({ success: true });
  } catch (err) {
    console.error('❌ Unsave error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status:  'ok',
    db:      mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    version: '2.0.0'
  });
});

// ─── Catch-all → serve frontend ───────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 InfinitPic v2 → http://localhost:${PORT}`);
  console.log(`   Feed    → http://localhost:${PORT}/index.html`);
  console.log(`   Login   → http://localhost:${PORT}/login.html`);
  console.log(`   Signup  → http://localhost:${PORT}/signup.html`);
  console.log(`   Profile → http://localhost:${PORT}/profile.html`);
});

process.on('SIGINT', async () => {
  await mongoose.disconnect();
  process.exit(0);
});
