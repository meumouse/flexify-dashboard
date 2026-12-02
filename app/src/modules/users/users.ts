import { __ } from '@/core/i18n';
import type { User } from './api';

/**
 * The arithmetic of the users screen, apart from what draws it: passwords, the import mapping and
 * the export rows.
 */

/**
 * A password nobody has to think of, long enough that nobody has to think about it again. Drawn
 * from `crypto.getRandomValues`, never `Math.random`.
 *
 * @param length Number of characters.
 */
export function generatePassword(length = 20): string {
	const alphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*';
	const values = new Uint32Array(length);

	crypto.getRandomValues(values);

	return Array.from(values, (value) => alphabet[value % alphabet.length]).join('');
}

/** A field a column of an imported file can fill. */
export interface ImportField {
	value: string;
	label: string;
	required?: boolean;
}

/** The fields of a user a spreadsheet can fill, in the order the mapping offers them. */
export function importFields(): ImportField[] {
	return [
		{ value: 'username', label: __('Username'), required: true },
		{ value: 'email', label: __('Email'), required: true },
		{ value: 'password', label: __('Password') },
		{ value: 'name', label: __('Display name') },
		{ value: 'first_name', label: __('First name') },
		{ value: 'last_name', label: __('Last name') },
		{ value: 'url', label: __('Website') },
		{ value: 'description', label: __('Biography') },
		{ value: 'roles', label: __('Roles') },
	];
}

const ALIASES: Record<string, string[]> = {
	username: ['username', 'userlogin', 'login', 'user'],
	email: ['email', 'emailaddress', 'mail'],
	password: ['password', 'pass'],
	name: ['displayname', 'name', 'fullname'],
	first_name: ['firstname', 'givenname'],
	last_name: ['lastname', 'surname', 'familyname'],
	url: ['url', 'website', 'site'],
	description: ['description', 'bio', 'biography', 'about'],
	roles: ['roles', 'role'],
};

/**
 * Match the file's headings to the fields, by what they are called.
 *
 * "E-mail", "email address" and "Email" all mean the same column, and a person should not have to
 * say so when the heading already did. A field is given to one heading only: the first one.
 *
 * @param headers The first row of the file.
 * @returns Heading → field.
 */
export function guessMapping(headers: string[]): Record<string, string> {
	const normalise = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');
	const mapping: Record<string, string> = {};

	headers.forEach((header) => {
		const field = Object.entries(ALIASES).find(([, names]) => names.includes(normalise(header)));

		if (field && !Object.values(mapping).includes(field[0])) {
			mapping[header] = field[0];
		}
	});

	return mapping;
}

/**
 * The body of `POST wp/v2/users` for one row of the file.
 *
 * @param row The row, by heading.
 * @param mapping Heading → field.
 * @param options.role The role everyone gets, unless the file's own roles are used and the row has some.
 * @param options.useFileRoles Take the roles from the file.
 */
export function rowToUser(row: Record<string, string>, mapping: Record<string, string>, options: { role: string; useFileRoles: boolean }): Record<string, unknown> {
	const user: Record<string, unknown> = {};

	Object.entries(mapping).forEach(([header, field]) => {
		const value = (row[header] ?? '').trim();

		if (!value || !field) {
			return;
		}

		user[field] = field === 'roles' ? value.split(/[;,]/).map((item) => item.trim()).filter(Boolean) : value;
	});

	if (!options.useFileRoles || !user.roles) {
		user.roles = [options.role];
	}

	// Somebody has to have a password, and one nobody knows is safer than one everybody does.
	if (!user.password) {
		user.password = generatePassword();
	}

	return user;
}

/**
 * The row of the CSV export for a user, with the columns `exportUsersToCSV` writes.
 *
 * @param user The user, from `context=edit`.
 */
export function exportRow(user: User): Record<string, unknown> {
	return {
		id: user.id,
		username: user.slug,
		email: user.email,
		name: user.name,
		first_name: user.first_name ?? '',
		last_name: user.last_name ?? '',
		url: user.url,
		description: user.description,
		roles: user.roles,
		registered: user.registered_date,
		avatar_url: user.avatar_urls?.['96'] ?? '',
	};
}

/**
 * A date as the lists show it ("10 Jan 2026"), or a dash.
 *
 * @param value ISO date.
 * @param style `medium` in lists, `long` on a profile.
 */
export function formatDate(value: string | null | undefined, style: 'medium' | 'long' = 'medium'): string {
	if (!value) {
		return '—';
	}

	const date = new Date(value.replace(' ', 'T'));

	return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: style }).format(date);
}

/**
 * A moment as the lists show it ("10 Jan 2026, 14:00").
 *
 * @param value ISO date or MySQL datetime.
 */
export function formatDateTime(value: string | null | undefined): string {
	if (!value) {
		return '—';
	}

	const date = new Date(value.replace(' ', 'T'));

	return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
