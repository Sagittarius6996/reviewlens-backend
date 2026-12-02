'use strict';
/**
 * ReviewLens ML inference in pure JavaScript (no Python needed at runtime).
 * Loads the JSON exported by train_models.py (TF-IDF vocab + Logistic Regression weights)
 * and scores a review text: P(fake) and sentiment probabilities.
 *
 * Use in backend/server.js:
 *   const { loadModel, fakeProbability, sentimentOfML, genuineRating } = require('./fakeDetector');
 *   const fakeModel = loadModel(require('./fake_detector.json'));
 *   const p = fakeProbability(fakeModel, "Love this! Well made..."); // 0..1
 *
 * Tokenisation MUST match train_models.py clean_text + TfidfVectorizer:
 *   lowercase -> keep [a-z0-9\s'] -> tokens = /[a-z0-9']+/g -> 1-grams + 2-grams
 *   tf = 1 + log(count) (sublinear), value = tf * idf, then L2-normalise.
 */
const fs = require('fs');
const path = require('path');

function loadModel(jsonOrPath) {
  const data = typeof jsonOrPath === 'string'
    ? JSON.parse(fs.readFileSync(jsonOrPath, 'utf8'))
    : jsonOrPath;
  const index = new Map();
  data.vocabulary.forEach((word, i) => index.set(word, i));
  return { ...data, index };
}

function loadModelIfExists(fileName) {
  const p = path.join(__dirname, fileName);
  try {
    if (fs.existsSync(p)) return loadModel(p);
  } catch (e) { /* fall back to rule-based engine */ }
  return null;
}

function tokenize(text) {
  const clean = String(text || '').toLowerCase().replace(/[^a-z0-9\s']/g, ' ');
  return clean.match(/[a-z0-9']+/g) || [];
}

function tfidfVector(model, text) {
  const tokens = tokenize(text);
  const counts = new Map();
  const add = (gram) => {
    const idx = model.index.get(gram);
    if (idx !== undefined) counts.set(idx, (counts.get(idx) || 0) + 1);
  };
  for (let i = 0; i < tokens.length; i++) {
    add(tokens[i]);
    if (i + 1 < tokens.length) add(tokens[i] + ' ' + tokens[i + 1]);
  }
  // sparse vector: Map idx -> tfidf value (L2 normalised)
  const vec = new Map();
  let norm = 0;
  for (const [idx, c] of counts) {
    const v = (1 + Math.log(c)) * model.idf[idx];
    vec.set(idx, v);
    norm += v * v;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [idx, v] of vec) vec.set(idx, v / norm);
  return vec;
}

function predictProba(model, text) {
  const vec = tfidfVector(model, text);
  const scores = model.coef.map((row, k) => {
    let s = model.intercept[k] || 0;
    for (const [idx, v] of vec) s += row[idx] * v;
    return s;
  });
  // Binary logistic: sklearn stores ONE coef row for 2 classes; P(class1) = sigmoid(score)
  if (model.label_names.length === 2 && model.coef.length === 1) {
    const p1 = 1 / (1 + Math.exp(-scores[0]));
    return { [model.label_names[0]]: 1 - p1, [model.label_names[1]]: p1 };
  }
  // Multiclass softmax
  const max = Math.max(...scores);
  const exps = scores.map(s => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  const out = {};
  model.label_names.forEach((label, i) => { out[label] = exps[i] / sum; });
  return out;
}

/** P(review is fake). Model labels are ["real","fake"]. Returns null if no model. */
function fakeProbability(model, text) {
  if (!model) return null;
  const p = predictProba(model, text);
  return typeof p.fake === 'number' ? p.fake : null;
}

/** ML sentiment: {positive, neutral, negative} probabilities. */
function sentimentOfML(model, text) {
  if (!model) return null;
  return predictProba(model, text);
}

/**
 * Genuine rating: average rating using only likely-real reviews.
 * reviews: [{text, rating}]  threshold: drop reviews with P(fake) >= 0.5
 * Returns { shownRating, genuineRating, fakeCount, realCount, fakePercent }
 */
function genuineRating(model, reviews, threshold = 0.5) {
  const rated = (reviews || []).filter(r => typeof r.rating === 'number');
  if (!rated.length) return { shownRating: null, genuineRating: null, fakeCount: 0, realCount: 0, fakePercent: 0 };
  const shownRating = +(rated.reduce((a, r) => a + r.rating, 0) / rated.length).toFixed(1);
  if (!model) return { shownRating, genuineRating: shownRating, fakeCount: 0, realCount: rated.length, fakePercent: 0 };
  let fakeCount = 0;
  const realRatings = [];
  for (const r of rated) {
    const p = fakeProbability(model, r.text);
    if (p !== null && p >= threshold) fakeCount++;
    else realRatings.push(r.rating);
  }
  const genuine = realRatings.length ? +(realRatings.reduce((a, b) => a + b, 0) / realRatings.length).toFixed(1) : shownRating;
  return {
    shownRating,
    genuineRating: genuine,
    fakeCount,
    realCount: realRatings.length,
    fakePercent: Math.round((fakeCount / rated.length) * 100),
  };
}

module.exports = { loadModel, loadModelIfExists, fakeProbability, sentimentOfML, genuineRating, predictProba };
