import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { findestRequest } from './GenericFunctions';

const STATUSES = [
	{ name: 'Any', value: '' },
	{ name: 'Archived', value: 'uploaded' },
	{ name: 'Failed', value: 'failed' },
	{ name: 'Needs Review', value: 'needs_review' },
	{ name: 'No Rule Matched', value: 'no_rule' },
	{ name: 'Pending', value: 'pending' },
	{ name: 'Plan Limit Reached', value: 'plan_limit' },
];

export class Findest implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Findest',
		name: 'findest',
		icon: { light: 'file:findest.svg', dark: 'file:findest.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Send files to Findest to be classified by AI and filed in Google Drive, OneDrive or Dropbox, and read your archived documents',
		defaults: { name: 'Findest' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'findestApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Document', value: 'document' },
					{ name: 'Rule', value: 'rule' },
				],
				default: 'document',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['document'] } },
				options: [
					{
						name: 'Archive File',
						value: 'archive',
						description: 'Send a file to Findest to be classified, renamed and filed in your cloud',
						action: 'Archive a file',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get a document by ID',
						action: 'Get a document',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get your latest documents',
						action: 'Get many documents',
					},
				],
				default: 'archive',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['rule'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get your active rules',
						action: 'Get many rules',
					},
				],
				default: 'getAll',
			},
			// Archive
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: { show: { resource: ['document'], operation: ['archive'] } },
				description:
					'Name of the binary property with the file: PDF, image, .docx, .xlsx, .txt or .csv, up to 25 MB. Gmail, Outlook and IMAP triggers put attachments in attachment_0, attachment_1, and so on.',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['document'], operation: ['archive'] } },
				options: [
					{
						displayName: 'File Name',
						name: 'fileName',
						type: 'string',
						default: '',
						description:
							'Overrides the file name of the binary data. Findest renames the file when it archives it.',
					},
					{
						displayName: 'Rule Name or ID',
						name: 'ruleId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getRules' },
						default: '',
						description:
							'Leave empty and the AI picks the matching rule. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
			// Get
			{
				displayName: 'Document ID',
				name: 'documentId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['document'], operation: ['get'] } },
			},
			// Get many
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['document'], operation: ['getAll'] } },
				options: [
					{
						displayName: 'Status',
						name: 'status',
						type: 'options',
						options: STATUSES,
						default: '',
					},
				],
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 200 },
				default: 50,
				displayOptions: { show: { resource: ['document'], operation: ['getAll'] } },
				description: 'Max number of results to return',
			},
		],
	};

	methods = {
		loadOptions: {
			async getRules(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const res = await findestRequest.call(this, 'GET', '/rules');
				const rules = (res.rules as IDataObject[]) ?? [];
				return [
					{ name: '— Let the AI Choose —', value: '' },
					...rules.map((r) => ({ name: String(r.name), value: String(r.id), description: String(r.folder_name ?? '') })),
				];
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				if (resource === 'rule' && operation === 'getAll') {
					const res = await findestRequest.call(this, 'GET', '/rules');
					for (const r of (res.rules as IDataObject[]) ?? []) out.push({ json: r, pairedItem: { item: i } });
					continue;
				}

				if (operation === 'archive') {
					const prop = this.getNodeParameter('binaryPropertyName', i) as string;
					const binary = this.helpers.assertBinaryData(i, prop);
					const buffer = await this.helpers.getBinaryDataBuffer(i, prop);
					if (buffer.length > 25 * 1024 * 1024) {
						throw new NodeOperationError(this.getNode(), 'The file is larger than 25 MB, the Findest limit', { itemIndex: i });
					}
					const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
					const fileName = (extra.fileName as string) || binary.fileName || 'document.pdf';
					const ruleId = extra.ruleId as string | undefined;
					const body: IDataObject = {
						filename: fileName,
						mime_type: binary.mimeType,
						data_base64: buffer.toString('base64'),
					};
					if (ruleId) body.rule_id = ruleId;
					const res = await findestRequest.call(this, 'POST', '/documents', body);
					out.push({ json: res.document as IDataObject, pairedItem: { item: i } });
				} else if (operation === 'get') {
					const id = this.getNodeParameter('documentId', i) as string;
					const res = await findestRequest.call(this, 'GET', `/documents/${encodeURIComponent(id)}`);
					out.push({ json: res.document as IDataObject, pairedItem: { item: i } });
				} else if (operation === 'getAll') {
					const status = (this.getNodeParameter('filters', i) as IDataObject).status;
					const limit = this.getNodeParameter('limit', i) as number;
					const qs: IDataObject = { limit };
					if (status) qs.status = status;
					const res = await findestRequest.call(this, 'GET', '/documents', undefined, qs);
					for (const d of (res.documents as IDataObject[]) ?? []) out.push({ json: d, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// API failures already carry the HTTP detail; anything else gets the item index.
				throw error instanceof NodeApiError
					? error
					: new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}
