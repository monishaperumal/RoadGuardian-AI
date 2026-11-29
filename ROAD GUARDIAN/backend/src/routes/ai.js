const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/schema');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Guardian Intelligence - Rule-based AI responses with optional LLM integration
const HAZARD_RULES = {
  pothole: {
    keywords: ['pothole', 'hole', 'crater', 'damaged road', 'road damage'],
    response: (input) => ({
      classification: 'Road Surface Hazard - Pothole',
      severity_estimate: 'Moderate to High',
      immediate_actions: [
        'Slow down and maneuver safely around the pothole',
        'Avoid sudden braking which can cause loss of control',
        'If unavoidable, grip the steering wheel firmly and maintain speed',
        'Report the location to local road authorities',
        'Use our Smart Incident Report to alert other drivers'
      ],
      safety_tips: [
        'Keep safe following distance to see road hazards ahead',
        'Avoid driving close to road edges where potholes are more common',
        'Report recurring potholes for faster resolution'
      ],
      next_steps: 'Report this on the Guardian Risk Radar to alert other drivers in the area.',
      data_source: 'Guardian Intelligence Rule-Based Analysis'
    })
  },
  accident: {
    keywords: ['accident', 'collision', 'crash', 'vehicle accident', 'car crash'],
    response: (input) => ({
      classification: 'Road Incident - Traffic Accident',
      severity_estimate: 'High to Critical',
      immediate_actions: [
        '⚠️ PRIORITY: Call emergency services (911) immediately if injuries are involved',
        'If safe to do so, move to a secure location away from traffic',
        'Turn on hazard lights to warn other drivers',
        'Do not move injured persons unless there is immediate danger',
        'Preserve the accident scene for emergency responders',
        'Take photos only if it is completely safe to do so'
      ],
      safety_tips: [
        'Never obstruct traffic lanes unnecessarily',
        'Keep emergency contact numbers saved in your phone',
        'Maintain first-aid supplies in your vehicle'
      ],
      emergency_note: 'If there are injuries, CALL 911 IMMEDIATELY. Do not rely on apps in true emergencies.',
      next_steps: 'Use the SOS Assistant for emergency contacts and guidance. Report on the hazard map to warn others.',
      data_source: 'Guardian Intelligence Rule-Based Analysis'
    })
  },
  waterlogging: {
    keywords: ['waterlogging', 'flood', 'flooding', 'water on road', 'flooded', 'heavy rain', 'puddle'],
    response: (input) => ({
      classification: 'Weather Hazard - Waterlogging / Flooding',
      severity_estimate: 'Moderate to Critical',
      immediate_actions: [
        'Do NOT attempt to drive through water of unknown depth',
        '30cm (1 foot) of water can cause most cars to float',
        'If your vehicle stalls in water, exit carefully and move to higher ground',
        'Avoid low-lying roads and underpasses during heavy rain',
        'Check official weather and traffic alerts before traveling'
      ],
      safety_tips: [
        'Turn around, don\'t drown — a flooded road is never worth the risk',
        'Water can hide damaged road surfaces, sharp debris, or open manholes',
        'Allow extra stopping distance on wet roads'
      ],
      next_steps: 'Report this flood point on the Guardian Risk Radar and check for alternate routes in the Safe Route Planner.',
      data_source: 'Guardian Intelligence Rule-Based Analysis'
    })
  },
  visibility: {
    keywords: ['fog', 'poor visibility', 'dark', 'poor lighting', 'night', 'misty', 'haze'],
    response: (input) => ({
      classification: 'Visibility Hazard',
      severity_estimate: 'Moderate',
      immediate_actions: [
        'Reduce speed significantly — visibility reduction requires longer reaction time',
        'Use low-beam headlights in fog (high beams reflect off fog and reduce visibility)',
        'Use fog lights if your vehicle is equipped with them',
        'Increase following distance to at least 4 seconds',
        'Pull over safely if visibility becomes dangerously low'
      ],
      safety_tips: [
        'Never assume other drivers can see you',
        'Keep windshield clean for maximum visibility',
        'Report poor lighting to local authorities if it is a recurring issue'
      ],
      next_steps: 'Report this area on the Guardian Risk Radar to warn other drivers.',
      data_source: 'Guardian Intelligence Rule-Based Analysis'
    })
  },
  general_safety: {
    keywords: ['safe', 'safety', 'tips', 'advice', 'precaution', 'guidance'],
    response: (input) => ({
      classification: 'General Road Safety Guidance',
      severity_estimate: 'N/A',
      recommendations: [
        'Always wear a seatbelt — it is the single most effective safety device',
        'Observe posted speed limits, especially in residential areas',
        'Never use a phone while driving unless on hands-free',
        'Check tyres, brakes, and lights regularly',
        'Maintain safe following distance',
        'Be extra cautious at intersections',
        'Adjust driving for weather conditions'
      ],
      next_steps: 'Explore the Community Safety Intelligence section for area-specific hazard insights.',
      data_source: 'Guardian Intelligence Rule-Based Analysis'
    })
  },
  route: {
    keywords: ['route', 'safer route', 'which way', 'alternative', 'path', 'directions'],
    response: (input) => ({
      classification: 'Route Safety Query',
      severity_estimate: 'N/A',
      recommendation: 'Use the Safe Route Planner feature for turn-by-turn route comparison with hazard overlay.',
      available_data: [
        'Community-reported hazard locations',
        'Historical incident patterns',
        'Time-of-day risk patterns',
        'Weather-related risk indicators (when available)'
      ],
      limitations: 'Real-time traffic and live road conditions require integration with traffic APIs which may need configuration.',
      next_steps: 'Navigate to the Safe Route Planner and enter your origin and destination.',
      data_source: 'Guardian Intelligence Route Advisory'
    })
  }
};

function classifyInput(input) {
  const lower = input.toLowerCase();
  for (const [key, rule] of Object.entries(HAZARD_RULES)) {
    if (rule.keywords.some(kw => lower.includes(kw))) {
      return key;
    }
  }
  return 'general_safety';
}

function buildGuardianResponse(userInput) {
  const category = classifyInput(userInput);
  const rule = HAZARD_RULES[category];
  const responseData = rule.response(userInput);

  return {
    role: 'assistant',
    content: formatResponse(responseData, category, userInput),
    metadata: {
      category,
      mode: process.env.GEMINI_API_KEY ? 'ai_powered' : 'demo_rule_based',
      disclaimer: process.env.GEMINI_API_KEY 
        ? 'AI-powered response. Verify critical decisions with official sources.'
        : '⚠️ DEMO MODE: This is a rule-based response. Connect an AI API for enhanced intelligence.'
    }
  };
}

function formatResponse(data, category, input) {
  let text = '';

  if (data.classification) {
    text += `**🛡️ Guardian Analysis: ${data.classification}**\n\n`;
  }
  if (data.severity_estimate && data.severity_estimate !== 'N/A') {
    text += `**Estimated Severity:** ${data.severity_estimate}\n\n`;
  }
  if (data.emergency_note) {
    text += `🚨 **EMERGENCY NOTICE:** ${data.emergency_note}\n\n`;
  }
  if (data.immediate_actions) {
    text += `**Immediate Actions:**\n${data.immediate_actions.map(a => `• ${a}`).join('\n')}\n\n`;
  }
  if (data.safety_tips) {
    text += `**Safety Tips:**\n${data.safety_tips.map(t => `• ${t}`).join('\n')}\n\n`;
  }
  if (data.recommendations) {
    text += `**Recommendations:**\n${data.recommendations.map(r => `• ${r}`).join('\n')}\n\n`;
  }
  if (data.recommendation) {
    text += `**Recommendation:** ${data.recommendation}\n\n`;
  }
  if (data.available_data) {
    text += `**Available Data Sources:**\n${data.available_data.map(d => `• ${d}`).join('\n')}\n\n`;
  }
  if (data.limitations) {
    text += `**Data Limitations:** ${data.limitations}\n\n`;
  }
  if (data.next_steps) {
    text += `**Next Steps:** ${data.next_steps}\n\n`;
  }
  text += `*Source: ${data.data_source}*`;
  return text;
}

// Optional: LLM integration (Gemini)
async function callLLM(userMessage, history, systemPrompt) {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const chat = model.startChat({
      history: history.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      })),
      generationConfig: { maxOutputTokens: 1000 }
    });

    const result = await chat.sendMessage(systemPrompt + '\n\nUser: ' + userMessage);
    return result.response.text();
  } catch (err) {
    console.error('LLM call error:', err);
    return null;
  }
}

// GET /api/ai/conversations
router.get('/conversations', authenticateToken, (req, res) => {
  try {
    const conversations = db.prepare(`
      SELECT c.*, 
        (SELECT content FROM ai_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT COUNT(*) FROM ai_messages WHERE conversation_id = c.id) as message_count
      FROM ai_conversations c
      WHERE c.user_id = ?
      ORDER BY c.updated_at DESC
      LIMIT 20
    `).all(req.user.id);

    res.json({ conversations });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve conversations' });
  }
});

// GET /api/ai/conversations/:id/messages
router.get('/conversations/:id/messages', authenticateToken, (req, res) => {
  try {
    const conversation = db.prepare('SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);

    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

    const rawMessages = db.prepare('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(req.params.id);

    const messages = rawMessages.map(m => {
      let meta = {};
      if (m.metadata) {
        try {
          meta = typeof m.metadata === 'string' ? JSON.parse(m.metadata) : m.metadata;
        } catch {}
      }
      return { ...m, metadata: meta };
    });

    res.json({ conversation, messages });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve messages' });
  }
});

// POST /api/ai/chat
router.post('/chat', authenticateToken, [
  body('message').trim().isLength({ min: 1, max: 2000 }).withMessage('Message must be 1–2000 characters'),
  body('conversationId').optional().isString(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { message, conversationId } = req.body;

    // Get or create conversation
    let convId = conversationId;
    if (!convId) {
      convId = uuidv4();
      const title = message.length > 50 ? message.substring(0, 50) + '...' : message;
      db.prepare('INSERT INTO ai_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(convId, req.user.id, title);
    } else {
      const conv = db.prepare('SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?')
        .get(convId, req.user.id);
      if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    }

    // Save user message
    const userMsgId = uuidv4();
    db.prepare('INSERT INTO ai_messages (id, conversation_id, role, content) VALUES (?, ?, ?, ?)')
      .run(userMsgId, convId, 'user', message);

    // Get conversation history
    const history = db.prepare('SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(convId);

    // Try LLM first, fall back to rule-based
    let aiResponse;
    const systemPrompt = `You are Guardian Intelligence, an expert AI road safety assistant. 
    Provide accurate, practical road safety guidance. Always:
    1. Classify the hazard/situation type
    2. Provide specific actionable recommendations
    3. Include emergency guidance when relevant (always remind to call 911 for emergencies)
    4. Note when data is limited or estimated
    5. Never claim to have real-time data unless confirmed
    6. Be concise but comprehensive`;

    const llmResponse = await callLLM(message, history.slice(-10), systemPrompt);

    if (llmResponse) {
      aiResponse = {
        role: 'assistant',
        content: llmResponse,
        metadata: { mode: 'ai_powered', disclaimer: 'AI-powered response. Verify critical decisions with official sources.' }
      };
    } else {
      aiResponse = buildGuardianResponse(message);
    }

    // Save AI response
    const aiMsgId = uuidv4();
    db.prepare('INSERT INTO ai_messages (id, conversation_id, role, content, metadata) VALUES (?, ?, ?, ?, ?)')
      .run(aiMsgId, convId, 'assistant', aiResponse.content, JSON.stringify(aiResponse.metadata || {}));

    // Update conversation timestamp
    db.prepare('UPDATE ai_conversations SET updated_at = datetime(\'now\') WHERE id = ?').run(convId);

    res.json({
      conversationId: convId,
      message: {
        id: aiMsgId,
        role: 'assistant',
        content: aiResponse.content,
        metadata: aiResponse.metadata,
        created_at: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: 'Failed to process request' });
  }
});

// DELETE /api/ai/conversations/:id
router.delete('/conversations/:id', authenticateToken, (req, res) => {
  try {
    const result = db.prepare('DELETE FROM ai_conversations WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Conversation not found' });
    res.json({ message: 'Conversation deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

module.exports = router;
