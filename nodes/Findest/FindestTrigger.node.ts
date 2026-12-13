import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { findestRequest } from './GenericFunctions';

const ATTENTION = new Set(['no_rule', 'failed', 'plan_limit', 'needs_review']);

export class FindestTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Findest Trigger',
		name: 'findestTrigger',
		icon: { light: 'file:findest.svg', dark: 'file:findest.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when Findest archives an email attachment, or when one needs attention',
		defaults: { name: 'Findest Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'findestApi', required: true }],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				options: [
					{
						name: 'Document Archived',
						value: 'archived',
						description: 'A document was filed in Google Drive, OneDrive or Dropbox',
					},
					{
						name: 'Document Needs Attention',
						value: 'attention',
						description: 'No rule matched, it failed, it hit the plan limit or it waits for review',
					},
				],
				default: 'archived',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as string;
		const state = this.getWorkflowStaticData('node') as { seen?: string[] };

		const qs: IDataObject = event === 'archived' ? { status: 'uploaded', limit: 50 } : { limit: 100 };
		const res = await findestRequest.call(this, 'GET', '/documents', undefined, qs);
		let docs = (res.documents as IDataObject[]) ?? [];
		if (event === 'attention') docs = docs.filter((d) => ATTENTION.has(String(d.status)));

		// Manual run: return the latest one as sample data, without moving state.
		if (this.getMode() === 'manual') {
			return docs.length ? [this.helpers.returnJsonArray([docs[0]])] : null;
		}

		// First activation: remember what exists, emit nothing.
		const ids = docs.map((d) => String(d.id));
		if (!state.seen) {
			state.seen = ids;
			return null;
		}

		const seen = new Set(state.seen);
		const fresh = docs.filter((d) => !seen.has(String(d.id)));
		// Keep a bounded memory: the current window plus what we had.
		state.seen = [...ids, ...state.seen.filter((id) => !ids.includes(id))].slice(0, 500);

		if (!fresh.length) return null;
		return [this.helpers.returnJsonArray(fresh.reverse())];
	}
}
