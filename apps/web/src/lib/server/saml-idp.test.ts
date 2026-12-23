import { describe, expect, it } from "vite-plus/test";
import {
  buildSamlAssertionXml,
  buildSamlIdpMetadataXml,
  escapeXml,
} from "#server/services/saml-idp";

describe("SAML 2.0 IdP XML builders", () => {
  it("escapes XML special characters to prevent injection", () => {
    expect(escapeXml(`<a attr="x">&'b'`)).toBe("&lt;a attr=&quot;x&quot;&gt;&amp;&apos;b&apos;");
  });

  it("generates standards-compliant IdP EntityDescriptor metadata XML", () => {
    const xml = buildSamlIdpMetadataXml({
      entityId: "https://id.example.test/saml/acme/metadata",
      ssoUrl: "https://id.example.test/saml/acme/sso",
      certificateBase64: "MIIBTESTCERT",
    });
    expect(xml).toContain('entityID="https://id.example.test/saml/acme/metadata"');
    expect(xml).toContain('Location="https://id.example.test/saml/acme/sso"');
    expect(xml).toContain("<ds:X509Certificate>MIIBTESTCERT</ds:X509Certificate>");
    expect(xml).toContain("urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect");
    expect(xml).toContain("urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST");
  });

  it("generates escaped SAML 2.0 Response and Assertion XML", () => {
    const xml = buildSamlAssertionXml({
      issuer: "https://id.example.test/saml/acme/metadata",
      audience: "https://sp.example.test/metadata",
      acsUrl: "https://sp.example.test/acs",
      subjectEmail: "ada@example.test",
      inResponseTo: "_req123",
      attributes: {
        email: "ada@example.test",
        groups: ["Engineering", "Ops<Admin>"],
      },
    });
    expect(xml).toContain('InResponseTo="_req123"');
    expect(xml).toContain("<saml:Audience>https://sp.example.test/metadata</saml:Audience>");
    expect(xml).toContain("<saml:AttributeValue>Ops&lt;Admin&gt;</saml:AttributeValue>");
  });
});
