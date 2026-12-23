export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSamlIdpMetadataXml(input: {
  entityId: string;
  ssoUrl: string;
  certificateBase64?: string;
}): string {
  const entityId = escapeXml(input.entityId);
  const ssoUrl = escapeXml(input.ssoUrl);
  const keyDescriptor = input.certificateBase64
    ? `
    <md:KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data>
          <ds:X509Certificate>${escapeXml(input.certificateBase64)}</ds:X509Certificate>
        </ds:X509Data>
      </ds:KeyInfo>
    </md:KeyDescriptor>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">
  <md:IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">${keyDescriptor}
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${ssoUrl}"/>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${ssoUrl}"/>
  </md:IDPSSODescriptor>
</md:EntityDescriptor>`;
}

export function buildSamlAssertionXml(input: {
  issuer: string;
  audience: string;
  acsUrl: string;
  subjectEmail: string;
  attributes?: Record<string, string | string[]>;
  inResponseTo?: string;
  nowMs?: number;
  lifetimeMs?: number;
}): string {
  const nowMs = input.nowMs ?? Date.now();
  const notOnOrAfterMs = nowMs + (input.lifetimeMs ?? 5 * 60 * 1000);
  const issueInstant = new Date(nowMs).toISOString();
  const notOnOrAfter = new Date(notOnOrAfterMs).toISOString();
  const responseId = `_${crypto.randomUUID()}`;
  const assertionId = `_${crypto.randomUUID()}`;
  const inResponseToAttr = input.inResponseTo
    ? ` InResponseTo="${escapeXml(input.inResponseTo)}"`
    : "";

  const attrEntries = Object.entries(input.attributes ?? {});
  const attributeXml =
    attrEntries.length > 0
      ? `
      <saml:AttributeStatement>${attrEntries
        .map(([name, rawValue]) => {
          const values = Array.isArray(rawValue) ? rawValue : [rawValue];
          const valuesXml = values
            .map((v) => `<saml:AttributeValue>${escapeXml(v)}</saml:AttributeValue>`)
            .join("");
          return `<saml:Attribute Name="${escapeXml(name)}">${valuesXml}</saml:Attribute>`;
        })
        .join("")}</saml:AttributeStatement>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${responseId}" Version="2.0" IssueInstant="${issueInstant}" Destination="${escapeXml(input.acsUrl)}"${inResponseToAttr}>
  <saml:Issuer>${escapeXml(input.issuer)}</saml:Issuer>
  <samlp:Status>
    <samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/>
  </samlp:Status>
  <saml:Assertion ID="${assertionId}" Version="2.0" IssueInstant="${issueInstant}">
    <saml:Issuer>${escapeXml(input.issuer)}</saml:Issuer>
    <saml:Subject>
      <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${escapeXml(input.subjectEmail)}</saml:NameID>
      <saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">
        <saml:SubjectConfirmationData NotOnOrAfter="${notOnOrAfter}" Recipient="${escapeXml(input.acsUrl)}"${inResponseToAttr}/>
      </saml:SubjectConfirmation>
    </saml:Subject>
    <saml:Conditions NotBefore="${issueInstant}" NotOnOrAfter="${notOnOrAfter}">
      <saml:AudienceRestriction>
        <saml:Audience>${escapeXml(input.audience)}</saml:Audience>
      </saml:AudienceRestriction>
    </saml:Conditions>
    <saml:AuthnStatement AuthnInstant="${issueInstant}">
      <saml:AuthnContext>
        <saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef>
      </saml:AuthnContext>
    </saml:AuthnStatement>${attributeXml}
  </saml:Assertion>
</samlp:Response>`;
}
