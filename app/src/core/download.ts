/**
 * Hand the viewer a file made in the page (a CSV export), through a temporary link. The address is
 * released once the browser has taken the file.
 *
 * @param name File name, e.g. `tax-rates.csv`.
 * @param text Content.
 * @param type Media type.
 */
export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8'): void {
	const link = document.createElement('a');

	link.href = URL.createObjectURL(new Blob([text], { type }));
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 0);
}
