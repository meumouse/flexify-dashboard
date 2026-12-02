import { useQuery } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import type { PaymentProvider } from '@/shared/woo/payments';
import type { ApiSetting } from '@/shared/woo/settings';
import { useWooApi } from '../../api';

/** A payment gateway as `wc/v3/payment_gateways` describes it. */
export interface PaymentGateway {
	id: string;
	title: string;
	description: string;
	/** Position at checkout; WooCommerce leaves it empty for a gateway never ordered. */
	order: number | '';
	enabled: boolean;
	method_title: string;
	method_description: string;
	settings: Record<string, ApiSetting>;
	needs_setup?: boolean;
}

/** A bank account of the direct bank transfer gateway. */
export interface BankAccount {
	account_name: string;
	account_number: string;
	bank_name: string;
	sort_code: string;
	iban: string;
	bic: string;
}

export const paymentKeys = {
	root: ['woo', 'payments'],
	providers: ['woo', 'payments', 'providers'],
	gateways: ['woo', 'payments', 'gateways'],
	gateway: (id: string) => ['woo', 'payments', 'gateway', id],
	bacs: ['woo', 'payments', 'bacs-accounts'],
};

/**
 * The payment providers in WooCommerce's order: the gateways of installed plugins, the offline
 * methods, and the suggestions (`wc-admin/settings/payments/providers`, a POST that reads).
 */
export function useProviders() {
	const { admin } = useWooApi();

	return useQuery<{ providers: PaymentProvider[]; offline_payment_methods: PaymentProvider[] }>({
		key: paymentKeys.providers,
		query: () => admin.request('POST', 'settings/payments/providers', {}),
	});
}

export function useGateway(id: MaybeRefOrGetter<string>) {
	const { wc } = useWooApi();

	return useQuery<PaymentGateway>({ key: () => paymentKeys.gateway(toValue(id)), query: () => wc.request('GET', `payment_gateways/${toValue(id)}`) });
}

export function useBankAccounts(enabled: MaybeRefOrGetter<boolean>) {
	const { fd } = useWooApi();

	return useQuery<BankAccount[]>({ key: paymentKeys.bacs, query: () => fd('GET', 'payments/bacs-accounts'), enabled: () => toValue(enabled) });
}
