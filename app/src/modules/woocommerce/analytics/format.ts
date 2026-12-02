import { formatDate } from '../orders/orderFormat';
import type { ReportFormat } from '@/shared/woo/reports';
import { useWooStore } from '../store';

/** Writes a report value the way the store writes money, numbers and dates. */
export function useReportFormat(): (value: unknown, kind: ReportFormat) => string {
	const woo = useWooStore();

	return (value, kind) => {
		if (value === null || value === undefined || value === '') {
			return '—';
		}

		switch (kind) {
			case 'currency':
				return woo.price(Number(value));
			case 'number':
				return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
			case 'percent':
				return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 })}%`;
			case 'date':
				return formatDate(String(value));
			default:
				return String(value);
		}
	};
}
