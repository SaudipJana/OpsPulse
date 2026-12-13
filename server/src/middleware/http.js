export const fail = (res, status, message) => res.status(status).json({ message });
export const validate = (schema, body, res) => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) { fail(res, 400, parsed.error.issues[0].message); return null; }
  return parsed.data;
};

export function notFound(_req,res){ return fail(res,404,'Route not found'); }
export function handleError(err,_req,res,_next){
  if (err.code === 11000) return fail(res, 409, 'Email already registered');
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON');
  if (err.type === 'entity.too.large') return fail(res, 413, 'Request too large');
  if (err.name === 'ValidationError') return fail(res, 400, 'Invalid data');
  console.error(err);
  fail(res, 500, 'Unexpected server error');

}
