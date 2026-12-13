import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class FindestApi implements ICredentialType {
	name = 'findestApi';

	displayName = 'Findest API';

	icon: Icon = {
		light: 'file:../nodes/Findest/findest.svg',
		dark: 'file:../nodes/Findest/findest.dark.svg',
	};

	documentationUrl = 'https://findest.site/api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Create one in Findest under Integrations → API keys (https://app.findest.site). It starts with fk_live_.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://rlarmblikgtxmqlertzg.supabase.co/functions/v1/public-api',
			url: '/me',
		},
	};
}
