import React from 'react'
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react'

const shared = {
  operator: '[Insert the legal name of the Chuka Comrades operator]',
  contact: '[Insert official privacy/support email address]',
  date: '26 December 2026',
}

function PrivacyPolicy() {
  return <>
    <p className="legal-eyebrow">CHUKA COMRADES · PRIVACY</p>
    <h1>Privacy Policy</h1>
    <p className="legal-lead">This policy explains what personal information Chuka Comrades may collect, why we use it, when it is shared, and the choices available to you.</p>
    <p className="legal-meta">Effective date: {shared.date} · Last updated: {shared.date}</p>

    <section><h2>1. Who we are</h2>
      <p>Chuka Comrades is a campus and student-community platform intended to bring together student services and community features, including Chuka Soko, hostel discovery, campus communication, events, Chuka City and academic tools. The service is operated by {shared.operator} (“we”, “us” or “our”).</p>
      <p>Privacy contact: {shared.contact}. This operator and contact information must be completed before the service is launched to the public.</p>
    </section>

    <section><h2>2. Information we may collect</h2>
      <ul>
        <li><strong>Account and profile information:</strong> name, email address, phone number, account type, profile details and authentication identifiers. We may use verification to help prevent duplicate or fraudulent accounts.</li>
        <li><strong>Student and academic details:</strong> information you choose to provide about your university, faculty, course, year, semester, class or class-representative role.</li>
        <li><strong>Landlord verification:</strong> where you apply to list accommodation as a landlord, we may request a selfie, national identity document images and number, phone and WhatsApp details, and evidence that you own or are authorised to manage the property. These documents are restricted to authorised reviewers for verification and fraud prevention.</li>
        <li><strong>Marketplace and accommodation information:</strong> listings, product or service details, prices, photographs, hostel and room details, availability, enquiries, requests and communications you submit.</li>
        <li><strong>Payments:</strong> payment references, transaction status, amount, currency and related records. Payments are processed by Paystack or another payment provider identified at checkout. We do not intend to store your full card credentials.</li>
        <li><strong>Messages and community content:</strong> messages, posts, comments, event information, reports and content you submit or share through features you use.</li>
        <li><strong>Technical and usage information:</strong> device and browser information, log data, approximate usage events, security events and information needed to keep the service reliable.</li>
      </ul>
    </section>

    <section><h2>3. Academic portal information and browser extension</h2>
      <p>If an academic-record browser extension or portal-sync feature is made available, it will access only the records and pages described in the consent screen, such as academic results and fee statements. The extension is intended to operate after you have signed in to the official university portal yourself.</p>
      <p>Chuka Comrades does not ask you to give us your university portal password, and the extension is not intended to read or store that password. Any record synchronisation must be based on your informed permission. You should be able to pause or revoke future syncing. You can continue to use the university portal independently.</p>
      <p>Portal data is used to display the academic or finance information you requested in your private dashboard, provide related features, and maintain service security. We will not make it public or use it for advertising. The final release must disclose exactly which fields are read, where they are stored, who can access them and how to delete them.</p>
    </section>

    <section><h2>4. Why we use information</h2>
      <ul>
        <li>Create and secure accounts, verify account types and prevent abuse.</li>
        <li>Provide marketplace, hostel, messaging, events, academic and other features you choose to use.</li>
        <li>Send service messages, order or enquiry notifications and important account notices.</li>
        <li>Process payments, maintain transaction records, resolve disputes and prevent fraud.</li>
        <li>Review landlord applications and protect students and other users from misleading listings.</li>
        <li>Diagnose errors, improve reliability and protect the platform and its users.</li>
        <li>Meet legal obligations and respond to lawful requests.</li>
      </ul>
    </section>

    <section><h2>5. When information is shared</h2>
      <p>We do not sell personal information. We may share limited information when necessary:</p>
      <ul>
        <li><strong>With other users:</strong> information included in your public profile, listing, post or enquiry. For example, a seller or landlord may receive the contact details you choose to share when you make an enquiry.</li>
        <li><strong>With service providers:</strong> providers supporting hosting, databases, authentication, file storage, payments, communications, security and technical support. They may process information only for the services they provide to us and subject to appropriate safeguards.</li>
        <li><strong>With payment providers:</strong> information needed to complete and reconcile a payment, including Paystack where it is used.</li>
        <li><strong>With university or public authorities:</strong> only where you direct us to do so, where necessary to protect rights and safety, or where the law requires it.</li>
        <li><strong>During a business change:</strong> if the service is reorganised or transferred, subject to appropriate confidentiality and legal protections.</li>
      </ul>
      <p>WhatsApp messages or notifications may be handled through WhatsApp and the relevant messaging infrastructure. WhatsApp is a third-party service with its own terms and privacy practices.</p>
    </section>

    <section><h2>6. Public content and contact details</h2>
      <p>Assume that listings, public posts, event details and other content you submit to public areas can be seen, copied or shared by other users. Do not publish passwords, identity documents, financial account details or information you do not want made public. Contact details are shared only as needed for the feature and choices you make, subject to the applicable feature settings.</p>
    </section>

    <section><h2>7. Storage, security and retention</h2>
      <p>We use access controls and reasonable technical and organisational safeguards designed to protect information. No internet service can guarantee absolute security. Keep your password confidential and tell us promptly if you suspect unauthorised access to your account.</p>
      <p>We retain information for as long as needed to provide the service, meet legal and accounting obligations, resolve disputes, enforce our terms and protect users. Retention periods vary by data type. Identity-verification records, payment records, messages and academic records should have documented retention and deletion schedules before launch.</p>
    </section>

    <section><h2>8. Your privacy choices and rights</h2>
      <p>Subject to applicable law, including Kenya’s Data Protection Act, 2019, you may have rights to be informed about the use of your information, request access, request correction of inaccurate information, request deletion where applicable, object to or restrict certain processing, withdraw consent where processing relies on consent, and raise a complaint with the Office of the Data Protection Commissioner.</p>
      <p>You can stop optional portal syncing by pausing or revoking the extension’s permission. You may also request help with account closure or personal-data requests using the contact details published in the app. Some records may need to be retained where the law permits or requires it.</p>
    </section>

    <section><h2>9. Children</h2>
      <p>Chuka Comrades is designed for a university community, not for children. If you are not legally able to consent to the processing of your information, use the service only with any parent or guardian authorisation required by law. If we become aware that information has been collected unlawfully from a child, we will take appropriate steps.</p>
    </section>

    <section><h2>10. International processing and third-party services</h2>
      <p>Some service providers may process information in countries outside Kenya. Where this occurs, we will use the safeguards required by applicable data-protection law. Links to third-party websites and services are governed by their own privacy notices; we are not responsible for their independent practices.</p>
    </section>

    <section><h2>11. Changes to this policy</h2>
      <p>We may update this policy as the platform changes or legal requirements evolve. We will publish the updated version here and revise the “Last updated” date. Where a change materially affects your rights or the way we use information, we will provide an appropriate notice.</p>
    </section>
  </>
}

function AboutChukaComrades() {
  return <>
    <p className="legal-eyebrow">CHUKA COMRADES · ABOUT</p>
    <h1>About Chuka Comrades</h1>
    <p className="legal-lead">One connected space for student life — helping the Chuka community learn, connect, discover opportunities and get things done.</p>
    <p className="legal-meta">Built for student life · Kenya</p>

    <section><h2>Our purpose</h2>
      <p>Chuka Comrades brings useful campus and community services together in one accessible platform. Our aim is to make student life more connected and practical, both on campus and around the wider Chuka community.</p>
    </section>
    <section><h2>What you can do</h2>
      <ul>
        <li><strong>My Class:</strong> organise class information, units, timetables, assignments, announcements and academic resources.</li>
        <li><strong>Academic Library:</strong> discover and share learning materials that help students study and prepare.</li>
        <li><strong>Chuka Soko:</strong> find products and services, discover local student businesses and connect with sellers.</li>
        <li><strong>Hostel:</strong> explore accommodation and manage relevant student housing information.</li>
        <li><strong>Community:</strong> connect with other students, discover events and clubs, and participate in campus activities.</li>
        <li><strong>Chuka Premier League and Chuka City:</strong> explore student sports and community experiences as those services become available.</li>
      </ul>
    </section>
    <section><h2>Built around the community</h2>
      <p>Chuka Comrades is designed to be useful because students and local community members contribute to it. We want people to share knowledge responsibly, support legitimate businesses, discover opportunities and build positive connections.</p>
    </section>
    <section><h2>Safety and responsibility</h2>
      <p>Use good judgement when meeting people, buying goods, booking accommodation or sharing information. Verify details before making payments, meet in public places when arranging in-person exchanges, and report suspicious activity. Read our <a href="#/terms">Terms of Service</a> and <a href="#/privacy">Privacy Policy</a> before using the platform.</p>
    </section>
    <section><h2>Our relationship with Chuka University</h2>
      <p>Chuka Comrades is an independent student-community platform. Unless expressly stated otherwise, it is not an official Chuka University website or university-operated service. University names and marks remain the property of their respective owners.</p>
    </section>
    <section><h2>Get in touch</h2>
      <p>For support, privacy requests or platform concerns, use the contact channel published within the app or the official Chuka Comrades support channel. We will publish verified contact details here when they are confirmed.</p>
    </section>
  </>
}

function TermsOfService() {
  return <>
    <p className="legal-eyebrow">CHUKA COMRADES · TERMS</p>
    <h1>Terms of Service</h1>
    <p className="legal-lead">These terms govern your access to and use of Chuka Comrades. By creating an account or using the service, you agree to these terms.</p>
    <p className="legal-meta">Effective date: {shared.date} · Last updated: {shared.date}</p>

    <section><h2>1. About the service</h2>
      <p>Chuka Comrades is a campus and student-community platform. Depending on availability, features may include student profiles, Chuka Soko marketplace, hostel discovery, community messaging, events, Chuka City, academic resources and student record tools. Some features may be introduced, changed, suspended or withdrawn as the platform develops.</p>
      <p>The service is operated by {shared.operator}. Contact: {shared.contact}.</p>
    </section>

    <section><h2>2. Accounts and eligibility</h2>
      <ul>
        <li>Provide accurate, current information and keep your account details up to date.</li>
        <li>Keep your sign-in credentials private. You are responsible for activity carried out through your account, except where unauthorised activity results from our failure to meet a legal duty.</li>
        <li>Do not create duplicate accounts, impersonate another person, misrepresent your status or bypass verification controls.</li>
        <li>Account types may have different eligibility checks and permissions. A student account does not automatically become a landlord account.</li>
        <li>Landlord access is subject to identity and property ownership or management checks and approval by the platform. Submitting an application does not guarantee approval.</li>
      </ul>
    </section>

    <section><h2>3. Free access, fees and payments</h2>
      <p>Student accounts are free. We may charge clearly disclosed fees for optional services, marketplace activities, listings, ticketed events or other paid transactions. Any applicable fee, tax, payment-provider charge and total payable amount should be shown before you confirm the transaction.</p>
      <p>Payments may be processed by Paystack. You may also be subject to the payment provider’s terms. Do not submit payment credentials except through the secure payment flow presented at checkout. A payment is not complete merely because you initiated it; rely on the confirmation shown by the platform or payment provider.</p>
      <p>Refunds, cancellations and payment disputes will be handled according to the terms shown for the relevant service, applicable law and the payment provider’s procedures. If a service-specific refund policy applies, it will be displayed before purchase.</p>
    </section>

    <section><h2>4. Chuka Soko and user-to-user transactions</h2>
      <p>Chuka Soko helps buyers and sellers discover products and services and contact one another. Unless a checkout flow expressly states otherwise, Chuka Comrades is not the seller of listed goods and does not guarantee the quality, safety, legality, availability, delivery or suitability of items or services offered by users.</p>
      <ul>
        <li>Sellers must have the right to offer the goods or services they list and must provide accurate descriptions, prices, photographs and availability.</li>
        <li>Buyers should verify a seller, item, price and delivery or collection arrangements before paying or sharing sensitive information.</li>
        <li>Do not list illegal, stolen, counterfeit, unsafe or prohibited goods or services.</li>
        <li>Do not manipulate listings, reviews, requests, prices or payment evidence, or use the platform to defraud or harass others.</li>
        <li>Where the platform charges a listing or request fee, the applicable fee and calculation will be shown before the user proceeds.</li>
      </ul>
      <p>Users are responsible for agreeing and fulfilling their own transaction arrangements unless a specific platform feature expressly provides otherwise. We may review reports and restrict listings or accounts where necessary to protect users.</p>
    </section>

    <section><h2>5. Hostel listings and landlord responsibilities</h2>
      <p>Landlords and accommodation managers must provide truthful property details, accurate prices, availability, amenities, photographs and location information. They must have lawful authority to advertise and manage the accommodation and must comply with applicable housing, safety, consumer and other laws.</p>
      <p>Verification is a platform screening step; it is not a guarantee that a property is safe, suitable, legally compliant or free from disputes. Students should inspect accommodation and confirm all material terms before paying a deposit or rent.</p>
      <p>Students are responsible for the agreements they enter into with landlords. A student adding a roommate must ensure that the arrangement is permitted by their tenancy agreement and applicable law. The platform’s display of occupants does not itself create a tenancy or make the platform a party to a rental agreement.</p>
    </section>

    <section><h2>6. Community content and conduct</h2>
      <p>You retain responsibility for content you submit. You must have the rights and permissions needed to post it. By submitting content, you give Chuka Comrades a limited, non-exclusive permission to host, store, display and distribute it as needed to operate, secure and improve the feature for which you submitted it.</p>
      <p>You must not post or send content that is unlawful, threatening, abusive, discriminatory, defamatory, deceptive, invasive of privacy, infringing of intellectual-property rights, sexually exploitative, or intended to facilitate fraud or harm. Do not spam, stalk, harass, impersonate, dox, distribute malware or attempt to access another user’s account or data.</p>
      <p>We may remove content, limit features or suspend accounts when we reasonably believe these terms or the law have been breached, or when necessary to protect users and the service. Where appropriate, we may provide an explanation and a way to appeal.</p>
    </section>

    <section><h2>7. Messaging and WhatsApp</h2>
      <p>Messages and notifications are intended to support platform interactions. Do not use them for spam, scams, threats or unlawful activity. If you choose to communicate through WhatsApp or another third-party messaging service, that service’s own terms and privacy rules apply. Keep sensitive information out of messages unless it is necessary and you trust the recipient.</p>
    </section>

    <section><h2>8. Academic tools and portal records</h2>
      <p>Academic resources, class information and record-dashboard features are provided for convenience and personal reference. Always rely on the official university portal, department or university office for authoritative academic and financial records.</p>
      <p>If an optional browser extension or portal-sync feature is offered, you must sign in to the official portal yourself and grant the permissions described before any records are read. Chuka Comrades does not ask for or store your university portal password. You are responsible for reviewing the permissions and keeping your browser and device secure. You can pause or revoke future syncing where the feature provides that control.</p>
    </section>

    <section><h2>9. Intellectual property</h2>
      <p>Chuka Comrades and its licensors own or control the platform software, branding, design and other platform materials, except for content owned by users or third parties. You may use the service for its intended personal or business purposes, subject to these terms. Do not copy, reverse engineer, sell, redistribute or misuse platform materials except where the law permits or we give written permission.</p>
      <p>You must not upload material that infringes another person’s copyright, trademark, privacy or other rights. We may restrict access to material following a credible rights complaint.</p>
    </section>

    <section><h2>10. Availability, changes and security</h2>
      <p>We aim to keep the service useful and available, but do not promise uninterrupted or error-free operation. Features may be updated, limited or temporarily unavailable for maintenance, security, legal or operational reasons. Do not attempt to disrupt the service, probe systems without permission, bypass access controls or introduce malicious code.</p>
    </section>

    <section><h2>11. Disclaimers and responsibility</h2>
      <p>To the extent permitted by law, the platform is provided on an “as available” basis. We do not guarantee user-generated listings, third-party services, accommodation, products, messages, academic materials or the conduct of other users. We are not a party to user-to-user sales or tenancy agreements unless a specific feature expressly says otherwise.</p>
      <p>Nothing in these terms excludes or limits liability that cannot lawfully be excluded or limited, including rights and remedies available to consumers under applicable Kenyan law. Where the law permits, we are not responsible for indirect losses arising from a user’s independent dealings with another user or third-party provider.</p>
    </section>

    <section><h2>12. Suspension and account closure</h2>
      <p>You may stop using the service and request account closure through the support channel published in the app. We may suspend or terminate access for serious or repeated breaches, fraud, security risks, legal requirements or misuse. We may retain limited records where necessary for legal compliance, security, dispute resolution or legitimate recordkeeping.</p>
    </section>

    <section><h2>13. Privacy</h2>
      <p>Our <a href="#/privacy">Privacy Policy</a> explains how personal information is collected and used. It forms part of these terms. Please read it before creating an account or using features that process personal information.</p>
    </section>

    <section><h2>14. Governing law and disputes</h2>
      <p>These terms are governed by the laws of Kenya. We encourage users to contact us first so we can try to resolve a concern informally. This does not prevent either party from using any legal rights or remedies available through the competent Kenyan courts or authorities.</p>
    </section>

    <section><h2>15. Changes to these terms</h2>
      <p>We may update these terms as features or legal requirements change. The updated version will be published on this page with a revised date. If a change materially affects users, we will provide an appropriate notice. Continued use after the effective date of an update means you accept the revised terms, to the extent permitted by law.</p>
    </section>
  </>
}

export default function LegalPages({ page }) {
  const isPrivacy = page === 'privacy'
  return <main className="legal-page">
    <header className="legal-topbar">
      <a className="legal-back" href="#home"><ArrowLeft size={17}/> Back to Chuka Comrades</a>
      <span className="legal-brand"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt=""/> CHUKA COMRADES</span>
    </header>
    <article className="legal-document">
      <div className="legal-icon">{isPrivacy ? <ShieldCheck size={24}/> : <FileText size={24}/>}</div>
      {page === 'about' ? <AboutChukaComrades/> : isPrivacy ? <PrivacyPolicy/> : <TermsOfService/>}
      <div className="legal-bottom-links">
        <a href="#/about">About</a><a href="#/privacy">Privacy Policy</a><a href="#/terms">Terms of Service</a>
      </div>
      <p className="legal-disclaimer">These are draft platform terms and privacy disclosures. The operator details, support contact, actual data flows, retention periods and feature-specific policies must be confirmed before public launch and reviewed by a qualified Kenyan data-protection/legal professional.</p>
    </article>
    <footer className="legal-footer">© {new Date().getFullYear()} Chuka Comrades · Made for student life.</footer>
  </main>
}
