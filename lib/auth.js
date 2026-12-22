export function isAuthed(req) {
  const passcode = req.headers.get('x-vault-passcode');
  return passcode && passcode === process.env.VAULT_PASSCODE;
}

export function unauthorized() {
  return Response.json({ error: 'Wrong passcode' }, { status: 401 });
}
