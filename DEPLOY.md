# Deploy ReviewLens Backend to Render (Free)

## Quick Deploy Steps

### 1. Create a GitHub Repository (if you haven't already)

```bash
cd reviewlens/backend
git init
git add .
git commit -m "Initial commit - ReviewLens backend"
```

Then create a new repository on GitHub and push:
```bash
git remote add origin https://github.com/YOUR_USERNAME/reviewlens-backend.git
git branch -M main
git push -u origin main
```

### 2. Deploy to Render

1. Go to [render.com](https://render.com) and sign up/login
2. Click **"New +"** → **"Web Service"**
3. Connect your GitHub repository
4. Configure:
   - **Name**: `reviewlens-backend` (or any name you want)
   - **Region**: Choose closest to you
   - **Branch**: `main`
   - **Root Directory**: Leave empty (or `backend` if you pushed the whole reviewlens folder)
   - **Runtime**: `Node`
   - **Build Command**: Leave empty (no dependencies to install)
   - **Start Command**: `node server.js`
   - **Instance Type**: `Free`

5. Click **"Create Web Service"**

### 3. Get Your Backend URL

After deployment completes (1-2 minutes), you'll get a URL like:
```
https://reviewlens-backend-xxxx.onrender.com
```

Test it by visiting: `https://reviewlens-backend-xxxx.onrender.com/health`

You should see:
```json
{"ok":true,"service":"reviewlens-backend","time":"2024-..."}
```

### 4. Update Chrome Extension

Open `reviewlens/extension/background.js` and find the line:
```javascript
const BACKEND_URL = 'http://localhost:8787';
```

Replace it with your Render URL:
```javascript
const BACKEND_URL = 'https://reviewlens-backend-xxxx.onrender.com';
```

Also update `reviewlens/extension/manifest.json` - add your Render domain to `host_permissions`:
```json
"host_permissions": [
  "https://reviewlens-backend-xxxx.onrender.com/*",
  ...
]
```

### 5. Reload Extension

1. Go to `chrome://extensions`
2. Click the refresh icon on ReviewLens
3. Test on a Flipkart product page!

## Notes

- **Free tier**: Backend may sleep after 15 minutes of inactivity (first request takes ~30 seconds to wake up)
- **Upgrade**: Render's paid tier ($7/month) keeps it always active
- **Alternative**: Deploy to Railway.app (similar free tier, faster cold starts)

## Troubleshooting

### CORS Errors
The backend has CORS enabled for all origins. If you get CORS errors, check the browser console and ensure the URL is correct.

### Backend Not Responding
- Check Render logs in the dashboard
- Verify the `/health` endpoint works
- Ensure `PORT` environment variable is not set (Render sets it automatically)

### Extension Can't Connect
- Make sure you updated BOTH `background.js` AND `manifest.json`
- Check that the URL doesn't have a trailing slash
- Reload the extension after changes
