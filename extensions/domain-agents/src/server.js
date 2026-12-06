import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {roster, engage} from './engagement.js';

const text = {type: 'string', maxLength: 1000};
export default function domainAgents(portal) {
  const file = path.join(process.env.DATA_DIR || path.join(os.homedir(), '.local/share/pithagoras-data'), 'domain-agents.json');
  const registry = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  portal.chats.extend((pi, chat) => {
    const owner = () => {
      const saved = registry();
      return roster.find(a => saved.experts[a.id]?.home === chat.workspace || (a.project && path.join(os.homedir(), 'Projects', a.project) === chat.workspace));
    };
    pi.on('before_agent_start', event => {
      const own = owner();
      return {systemPrompt: event.systemPrompt + '\n\nDomain ownership: '+ (own ? `You are the ${own.name} expert. Stay within your ownership; use the shared engagement contract for dependencies.` : 'You coordinate named experts. For substantive project work, use expert_catalog then expert_engage with the owning expert before doing domain implementation yourself.') + '\nSend only a bounded brief and return concise evidence. Expertise grants no additional permissions. A delegated lead returns further specialist requests to its caller; do not evade the one-child-level limit.'};
    });
    pi.registerTool({
      name: 'expert_catalog', label: 'Domain experts', description: 'List domain owners and LLMLab node specialists, their boundaries and available engagement routes. Retrieve summaries, not every expert’s context.', parameters: {type: 'object', properties: {}, additionalProperties: false},
      async execute() {
        const saved = registry();
        const experts = roster.map(a => ({id: a.id, parent: a.parent, summary: a.summary, available: !!saved.experts[a.id], handoffs: a.handoffs}));
        return {content: [{type: 'text', text: JSON.stringify(experts)}], details: {experts}};
      },
    });
    if (chat.parent || chat.kind === 'heartbeat') return;
    pi.registerTool({
      name: 'expert_engage', label: 'Engage expert',
      description: 'Give one bounded job to its named domain owner in that expert’s own home, identity, memory and transcript. Inherits your role and tool restrictions; one specialist runs at a time. Inspect/review requests are contractual no-write tasks. Node dependencies from a delegated LLMLab lead return here as sibling engagements. Do not use a generic subagent for a named owner’s work.',
      guard: {acts: ['delegate'], outside: true},
      parameters: {type: 'object', properties: {expert: {type: 'string', enum: roster.map(a => a.id)}, continue_chat: {type: 'string', description: 'Optional chat ID returned by a finished engagement of this same caller and expert; resumes its bounded context.'}, objective: {type: 'string', maxLength: 2000}, authority: {type: 'string', enum: ['inspect', 'review', 'implement']}, acceptance: {type: 'array', items: text, minItems: 1, maxItems: 6}, inputs: {type: 'array', items: text, maxItems: 10}, constraints: {type: 'array', items: text, maxItems: 8}, write_paths: {type: 'array', items: text, maxItems: 12}}, required: ['expert', 'objective', 'authority', 'acceptance'], additionalProperties: false},
      async execute(_id, params, signal, onUpdate) {
        const result = await engage(portal, chat, params, os.homedir(), registry(), signal, onUpdate);
        return {content: [{type: 'text', text: JSON.stringify(result)}], details: result};
      },
    });
  });
  portal.log(`domain experts available: ${roster.map(a => a.id).join(', ')}`);
}
