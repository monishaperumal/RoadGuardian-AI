const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const path = require('path');
const { db } = require('../database/schema');
const { authenticateToken } = require('../middleware/auth');
const { computeRiskMetrics, resolveGisLocation } = require('../services/potholeAgentPipeline');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../../data/uploads/analysis');
    require('fs').mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `analysis_${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) return cb(new Error('Only JPG, PNG, and WebP allowed'));
    cb(null, true);
  }
});

// Demo analysis rules for road images
const DEMO_ANALYSES = [
  {
    detected: 'Pothole / Road Surface Damage',
    confidence: 78,
    severity: 'high',
    description: 'Irregular surface depression detected that may indicate pothole or road damage. Multiple stress fractures visible.',
    recommendations: ['Slow down when approaching this area', 'Report to road maintenance authority', 'Use the incident report feature to alert other drivers'],
    hazard_type: 'pothole'
  },
  {
    detected: 'Water Accumulation',
    confidence: 85,
    severity: 'moderate',
    description: 'Standing water or waterlogged surface detected. Road surface reflection suggests significant water depth.',
    recommendations: ['Avoid driving through unless depth is confirmed safe', 'Look for alternate route', 'Report waterlogging location'],
    hazard_type: 'waterlogging'
  },
  {
    detected: 'Road Obstruction / Debris',
    confidence: 72,
    severity: 'high',
    description: 'Foreign objects or debris detected on road surface. May pose immediate danger to passing vehicles.',
    recommendations: ['Do not attempt to clear debris yourself if on a busy road', 'Alert emergency services if debris is causing traffic hazard', 'Report immediately to road authorities'],
    hazard_type: 'debris'
  },
  {
    detected: 'Clear Road Conditions',
    confidence: 91,
    severity: 'low',
    description: 'No significant hazards detected in this image. Road surface appears to be in good condition.',
    recommendations: ['Continue normal driving', 'Maintain standard safety precautions', 'Drive at appropriate speed for conditions'],
    hazard_type: null
  }
];

// POST /api/vision/analyze - Analyze road image
router.post('/analyze', authenticateToken, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Image file is required' });
  }

  try {
    let analysisResult;
    let mode = 'demo';

    // Try Gemini Vision API if available
    if (process.env.GEMINI_API_KEY) {
      try {
        const fs = require('fs');
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        const imageData = fs.readFileSync(req.file.path);
        const base64Image = imageData.toString('base64');
        const mimeType = req.file.mimetype;

        const prompt = `You are a road safety AI. Analyze this road image and identify any hazards.
        Respond in JSON format with these fields:
        {
          "detected": "Primary hazard name or 'Clear Road Conditions'",
          "confidence": <number 0-100>,
          "severity": "low|moderate|high|critical",
          "description": "Brief description of findings",
          "recommendations": ["action1", "action2"],
          "hazard_type": "pothole|waterlogging|debris|poor_lighting|construction|accident|clear|other"
        }
        Be honest about confidence levels. Note if image quality limits analysis.`;

        const result = await model.generateContent([
          prompt,
          { inlineData: { data: base64Image, mimeType } }
        ]);

        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          analysisResult = JSON.parse(jsonMatch[0]);
          mode = 'ai_powered';
        }
      } catch (visionErr) {
        console.error('Vision API error, using demo:', visionErr.message);
      }
    }

    // Fall back to deterministic/keyword-aware demo analysis (defaults to pothole detection)
    if (!analysisResult) {
      const nameLower = (req.file.originalname || '').toLowerCase();
      if (nameLower.includes('water') || nameLower.includes('flood') || nameLower.includes('puddle')) {
        analysisResult = DEMO_ANALYSES[1];
      } else if (nameLower.includes('debris') || nameLower.includes('block') || nameLower.includes('tree')) {
        analysisResult = DEMO_ANALYSES[2];
      } else if (nameLower.includes('clear') || nameLower.includes('clean') || nameLower.includes('good')) {
        analysisResult = DEMO_ANALYSES[3];
      } else {
        analysisResult = DEMO_ANALYSES[0];
      }
    }

    const lat = req.body?.latitude;
    const lng = req.body?.longitude;
    const gisContext = await resolveGisLocation({ latitude: lat, longitude: lng });
    const riskMetrics = computeRiskMetrics(analysisResult, gisContext, gisContext.weatherImpact);

    const response = {
      ...analysisResult,
      ...riskMetrics,
      gis_context: gisContext,
      image_url: `/uploads/analysis/${req.file.filename}`,
      analyzed_at: new Date().toISOString(),
      mode,
      disclaimer: mode === 'demo' 
        ? '⚠️ DEMO MODE: This is a simulated analysis result. Connect a Gemini Vision API key for real image analysis.'
        : '⚠️ AI-GENERATED ANALYSIS: Results are probabilistic estimates. Do not rely solely on AI analysis for safety decisions.',
      legal_notice: 'This analysis does not replace professional road safety inspection or emergency services.'
    };

    res.json(response);
  } catch (err) {
    console.error('Vision analyze error:', err);
    res.status(500).json({ error: 'Image analysis failed. Please try again.' });
  }
});

module.exports = router;
