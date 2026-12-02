import { computed } from 'vue';
import { useStoreSettings } from '../store';

/** A transactional e-mail as `StoreSettings::get_view_values('emails')` lists it. */
export interface StoreEmail {
	id: string;
	/** The class name, which WooCommerce's preview takes as the e-mail type. */
	class: string;
	title: string;
	description: string;
	enabled: boolean;
	/** Sent by hand from an order (the invoice), never on its own. */
	manual: boolean;
	customer: boolean;
	recipient: string;
}

/** What the e-mails view starts from: the e-mails and how to preview them. */
export interface EmailsBoot {
	emails: StoreEmail[];
	preview_url: string;
	preview_nonce: string;
	/** Whether WooCommerce edits e-mail content in the block editor. */
	block_editor: boolean;
}

/** The e-mails boot data, from the store settings page. */
export function useEmailsBoot() {
	const settings = useStoreSettings();

	return computed<EmailsBoot>(() => ({ emails: [], preview_url: '', preview_nonce: '', block_editor: false, ...(settings.boot.values as Partial<EmailsBoot> | null) }));
}

/**
 * The preview of an e-mail type, rendered by WooCommerce with sample data.
 *
 * @param previewUrl The signed preview address the page printed.
 * @param type The e-mail class name.
 */
export function previewUrl(previewUrl: string, type: string): string {
	const url = new URL(previewUrl, window.location.href);

	url.searchParams.set('type', type);

	return url.toString();
}
