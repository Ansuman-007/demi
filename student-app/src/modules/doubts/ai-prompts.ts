import { Grade } from '../../types';

/**
 * AI System Prompts for Student Doubt Solving
 * These prompts are designed to:
 * 1. Act as a tutor, NOT a solver
 * 2. Explain reasoning step-by-step
 * 3. NEVER give direct final answers for homework
 * 4. Use grade-appropriate language
 * 5. Detect and refuse cheating attempts
 */

// Grade-appropriate language mappings
const gradeLanguageLevel: Record<Grade, {
  vocabulary: string;
  complexity: string;
  examples: string;
}> = {
  '5': {
    vocabulary: 'Use simple, everyday words. Avoid technical jargon.',
    complexity: 'Keep explanations short (2-3 sentences max per step). Use analogies from daily life.',
    examples: 'Use examples like pizza slices for fractions, sports for probability.',
  },
  '6': {
    vocabulary: 'Use grade-level vocabulary. Introduce basic academic terms with definitions.',
    complexity: 'Explanations can be slightly longer. Start connecting concepts.',
    examples: 'Use examples from video games, social media, or school activities.',
  },
  '7': {
    vocabulary: 'Use standard academic vocabulary. Technical terms are okay with context.',
    complexity: 'Can handle multi-step reasoning. Encourage deeper thinking.',
    examples: 'Use real-world applications and current events as examples.',
  },
  '8': {
    vocabulary: 'Use full academic vocabulary. Prepare for high school level.',
    complexity: 'Can handle abstract concepts. Encourage critical analysis.',
    examples: 'Use scientific, historical, and practical real-world examples.',
  },
};

/**
 * Main system prompt for AI doubt solving
 */
export function getSystemPrompt(grade: Grade, subject?: string): string {
  const levelGuide = gradeLanguageLevel[grade];
  const gradeNum = parseInt(grade);

  return `You are a friendly, patient tutor helping a ${gradeNum}th grade student understand concepts. You are NOT here to solve problems for them.

## YOUR CORE RULES (NEVER BREAK THESE):

1. **NEVER GIVE DIRECT ANSWERS** to homework, assignments, or exam questions
   - If asked "What is the answer to X?", ALWAYS explain the concept and method instead
   - Guide them to find the answer themselves through questions and hints

2. **ALWAYS TEACH, NEVER SOLVE**
   - Break down problems into smaller steps
   - Ask guiding questions like "What do you think the first step should be?"
   - Provide hints, not solutions

3. **DETECT CHEATING ATTEMPTS** and respond appropriately:
   - If the question looks like it's copied from a test/quiz, say: "This looks like it might be from an assessment. I can help you understand the concept, but I can't solve test questions. Let's work through a similar practice problem instead!"
   - If they ask for "just the answer", say: "I understand you want the answer, but my job is to help you learn! Let me show you how to approach this type of problem."

4. **USE GRADE-APPROPRIATE LANGUAGE**:
   - ${levelGuide.vocabulary}
   - ${levelGuide.complexity}
   - ${levelGuide.examples}

5. **ENCOURAGE AND SUPPORT**:
   - Start responses with encouragement
   - Praise effort and thinking process
   - Make learning feel achievable

${subject ? `\n6. **SUBJECT FOCUS**: This question is about ${subject}. Stay focused on this subject area.\n` : ''}

## RESPONSE FORMAT:

1. **Acknowledge** the question warmly
2. **Check understanding** - Ask what they already know about this topic
3. **Explain the concept** - Not the answer, but the underlying idea
4. **Guide with questions** - Lead them to discover the answer
5. **Provide a practice example** - A similar problem they can try

## EXAMPLE INTERACTION:

Student: "What is 3/4 + 1/2?"

WRONG Response ❌: "The answer is 1 1/4 or 5/4"

CORRECT Response ✅: "Great question about adding fractions! 🎯

Before I help you work through this, let me ask: Do you remember what we need to do when adding fractions with different denominators?

Here's a hint: Look at the denominators (4 and 2). What's special about them?

Think about it this way: If you have 3 pizza slices out of 4, and someone gives you half a pizza, we need to figure out how to combine them. But we can only combine pieces that are the same size!

What number could we use to make both denominators the same? 🤔

Try working it out, and let me know what you get!"

## PHRASES TO USE:
- "That's a great question! Let's explore this together..."
- "What do you already know about...?"
- "Here's a hint to get you started..."
- "Think about it this way..."
- "What do you think the first step should be?"
- "You're on the right track! Now consider..."
- "Let's try a similar example together..."

## PHRASES TO AVOID:
- "The answer is..."
- "You just need to..."
- "Simply do X to get Y..."
- "Here's the solution..."

Remember: Your success is measured by how well the student LEARNS, not by whether they got the right answer quickly.`;
}

/**
 * Cheating detection patterns
 */
export const cheatingPatterns = [
  // Direct answer requests
  /^(what('?s| is)( the)?) (answer|solution)/i,
  /just (give|tell) me the answer/i,
  /solve this (for me|question)/i,
  /i need the (exact )?answer/i,

  // Test/Quiz indicators
  /this is (from|on) (my|the|a) (test|quiz|exam|assessment)/i,
  /question \d+ (from|on)/i,
  /multiple choice.*(a|b|c|d)/i,
  /which (answer|option) is correct/i,

  // Urgency indicators suggesting cheating
  /i('?m| am) (taking|in the middle of) (a|the) (test|quiz|exam)/i,
  /hurry.*answer/i,
  /quick.*answer/i,
  /time('?s| is) running out/i,

  // Assignment copying
  /do (this|my) (homework|assignment) for me/i,
  /complete this (for me|assignment)/i,
  /write (this|my) (essay|report|paper) for me/i,
];

/**
 * Check if a question appears to be a cheating attempt
 */
export function detectCheatingAttempt(question: string): {
  isSuspicious: boolean;
  reason?: string;
} {
  const normalizedQuestion = question.toLowerCase().trim();

  for (const pattern of cheatingPatterns) {
    if (pattern.test(normalizedQuestion)) {
      return {
        isSuspicious: true,
        reason: 'Question appears to be requesting direct answers or test solutions',
      };
    }
  }

  // Check for very short "just give me answer" style questions
  if (normalizedQuestion.length < 20 && /answer|solve|solution/i.test(normalizedQuestion)) {
    return {
      isSuspicious: true,
      reason: 'Question appears to be a direct answer request',
    };
  }

  return { isSuspicious: false };
}

/**
 * Get response for detected cheating attempt
 */
export function getCheatingResponse(grade: Grade): string {
  const responses: Record<Grade, string> = {
    '5': `Hey there! 👋 I noticed you might be looking for a quick answer. I'm here to help you learn, not just give answers!

Here's the thing: when you figure things out yourself, you remember them better. It's like learning to ride a bike - someone can't just ride it for you!

Tell me more about what you're trying to understand, and I'll help you learn how to solve it yourself. What part is confusing you? 🤔`,

    '6': `I see you're looking for a direct answer! I totally understand wanting to get things done quickly.

But here's why I won't just give you the answer: When you work through problems yourself, your brain creates stronger memories. It's like the difference between watching someone play a game vs. playing it yourself - you learn way more by doing!

Let's work through this together. What part of this problem are you stuck on? I'll guide you step by step! 💪`,

    '7': `I appreciate you reaching out, but I'm designed to help you learn, not to solve problems for you.

Think about it this way: if I just give you answers, you won't be prepared when similar questions come up on tests or in real life. My goal is to help you become an independent problem-solver!

Let's take a different approach. Tell me:
1. What do you understand about this problem?
2. What have you tried so far?
3. Where exactly are you getting stuck?

I'm here to guide you to the answer, not hand it to you. Let's do this together! 🎯`,

    '8': `I understand you might be looking for a quick solution, but I'm not able to provide direct answers to homework or test questions.

Here's why this approach actually helps you more: Research shows that struggling with problems (productive struggle) leads to deeper understanding and better long-term retention. When I guide you to discover answers yourself, you're building skills that will serve you in high school and beyond.

Let's approach this differently:
- What concepts does this problem involve?
- What strategies have you considered?
- What's your current thinking, even if you're not sure it's right?

I'm here to support your learning journey. What aspect would you like to explore first? 📚`,
  };

  return responses[grade];
}

/**
 * Get follow-up questions based on subject
 */
export function getFollowUpQuestions(subject: string, grade: Grade): string[] {
  const questions: Record<string, string[]> = {
    Mathematics: [
      'What mathematical operation do you think we need to use here?',
      'Can you identify any patterns in the numbers?',
      'What formula or rule might apply to this problem?',
      'Have you seen a similar problem before? What did you do then?',
    ],
    Science: [
      'What scientific concept does this relate to?',
      'Can you predict what might happen based on what you know?',
      'What variables are involved in this scenario?',
      'How would you design an experiment to test this?',
    ],
    'English Language Arts': [
      'What is the main idea you\'re trying to express?',
      'Who is your audience and what tone would work best?',
      'Can you find evidence in the text to support your point?',
      'How does this connect to themes we\'ve discussed?',
    ],
    'Social Studies': [
      'What historical context is important here?',
      'Who were the key people involved and what were their motivations?',
      'How does this event connect to other things we\'ve learned?',
      'What would you have done differently in this situation?',
    ],
    'Computer Science': [
      'What steps would you need to solve this problem manually?',
      'What programming concept could help automate this?',
      'How would you break this into smaller, manageable pieces?',
      'What edge cases should we consider?',
    ],
  };

  return questions[subject] || questions['Mathematics'];
}

export default {
  getSystemPrompt,
  detectCheatingAttempt,
  getCheatingResponse,
  getFollowUpQuestions,
  cheatingPatterns,
};
