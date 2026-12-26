// Checks a removal request before it is saved. The required fields are the ones the law lists: 17
// USC 512(c)(3) for copyright, and section 3 of the TAKE IT DOWN Act for intimate images. Asking
// for more than that would turn away people who have a right to send one.

export type RemovalRequest = {
  kind: 'copyright' | 'intimate-image';
  /** The typed name. It counts as an electronic signature */
  signature: string;
  on_behalf_of: string | null;
  email: string;
  phone: string | null;
  address: string | null;
  clip_location: string;
  original_work: string | null;
  details: string | null;
  shows_minor: boolean;
};

export type CheckedRequest =
  | { ok: true; request: RemovalRequest }
  | { ok: false; problems: string[] };

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkRequest(input: unknown): CheckedRequest {
  const form: Record<string, unknown> =
    typeof input === 'object' && input !== null ? { ...input } : {};
  const problems: string[] = [];

  function optional(name: string, label: string, limit: number): string | null {
    const value = form[name];
    const text = typeof value === 'string' ? value.trim() : '';
    if (text.length > limit) problems.push(`${label} is longer than ${limit} characters.`);
    return text || null;
  }
  function required(name: string, label: string, limit: number): string {
    const text = optional(name, label, limit);
    if (!text) problems.push(`${label} is missing.`);
    return text ?? '';
  }
  function ticked(name: string, label: string) {
    if (form[name] !== 'yes') problems.push(`${label} is not ticked.`);
  }

  const kind = form.kind;
  if (kind !== 'copyright' && kind !== 'intimate-image') {
    return { ok: false, problems: ['The kind of request is missing.'] };
  }

  const request: RemovalRequest = {
    kind,
    signature: required('signature', 'Your full name', 200),
    on_behalf_of: optional('on_behalf_of', 'The name of the person or company you act for', 200),
    email: required('email', 'Your email address', 320),
    phone: optional('phone', 'Your phone number', 50),
    address: optional('address', 'Your postal address', 500),
    clip_location: required('clip_location', 'Where the clip is', 2000),
    original_work: kind === 'copyright' ? required('original_work', 'Your original work', 2000) : null,
    details: optional('details', 'The extra details', 2000),
    shows_minor: kind === 'intimate-image' && form.shows_minor === 'yes',
  };
  if (request.email && !emailShape.test(request.email)) {
    problems.push('Your email address does not look complete.');
  }
  ticked('good_faith', 'The good faith statement');
  if (kind === 'copyright') ticked('accurate', 'The statement under penalty of perjury');

  return problems.length > 0 ? { ok: false, problems } : { ok: true, request };
}
