import type { ChatReply, ChatTurn, RepairResponse } from './types/api'

// Start the conversation immediately, without a second model call for every report.
export function firstQuestion(result: RepairResponse): ChatReply {
  const symptoms = result.symptoms.toLowerCase()
  if (symptoms.includes('follow-up observations:')) {
    return {
      answer: 'I’ve updated the report using your replies.',
      question: 'What would you like to go over next?',
      choices: ['What changed?', 'Explain the diagnosis', 'What should I ask a technician?'],
    }
  }
  const answer = 'One more detail could help narrow this down. Use what you’ve already noticed.'
  if (/leak|drip/.test(symptoms)) {
    return { answer, question: 'Where did you first notice the leak?',
      choices: ['Near a connection', 'On the housing', 'Under the machine', 'Not sure'] }
  }
  if (/noise|sound|rattl|grind|vibrat/.test(symptoms)) {
    return { answer, question: 'When was the sound or vibration most noticeable?',
      choices: ['At startup', 'While idling', 'Under load', 'All the time', 'Not sure'] }
  }
  if (/start|crank/.test(symptoms)) {
    return { answer, question: 'What happened the last time you tried to start it?',
      choices: ['Nothing happened', 'It clicked', 'It turned over', 'It started then stopped', 'Not sure'] }
  }
  return { answer, question: 'When did the problem first appear?',
    choices: ['Suddenly during use', 'Gradually over time', 'After maintenance', 'After storage', 'Not sure'] }
}

export function conversation(turns: ChatTurn[]) {
  return turns.filter(t => !t.error && (t.reply || t.result)).map(t => {
    const reply = t.reply ?? (t.result && firstQuestion(t.result))
    return ['User: ' + t.symptoms, reply && 'FieldFix: ' + reply.answer, reply?.question]
      .filter(Boolean).join('\n')
  }).join('\n').slice(-8000)
}

export function updatedSymptoms(report: RepairResponse, turns: ChatTurn[], message: string) {
  const marker = '\nFollow-up observations:\n'
  const [original, previous = ''] = report.symptoms.split(marker)
  const observations = [previous]
  let question = firstQuestion(report).question
  for (const turn of turns) {
    if (!turn.reply || turn.error) continue
    observations.push('Question: ' + question, 'User: ' + turn.symptoms)
    question = turn.reply.question
  }
  if (message) observations.push('User: ' + message)
  const recent = observations.filter(Boolean).join('\n')
  const prefix = original.slice(0, Math.max(650, 2500 - marker.length - recent.length)) + marker
  return prefix + recent.slice(-(2500 - prefix.length))
}
