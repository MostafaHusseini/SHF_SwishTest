const QRCode = require('qrcode');

class EmailService {
  constructor() {
    this.sentEmails = [];
  }

  async sendTicketEmail(ticket, order, baseUrl) {
    const ticketUrl = `${baseUrl}/ticket.html?token=${ticket.token}`;
    
    // Generate QR code data URL for preview
    const qrDataUrl = await QRCode.toDataURL(ticket.token, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });

    const emailSubject = `Din biljett till Föreningens Event & Mat (${ticket.id})`;
    
    const emailBody = `
Hej ${order.firstName}!

Tack för din anmälan och betalning via Swish!
Här är din inträdes- och matbiljett.

--------------------------------------------------
FÖRENINGENS EVENTBILJETT & MAT
--------------------------------------------------
Biljett-ID: ${ticket.id}
Namn: ${order.firstName} ${order.lastName}
E-post: ${order.email}
Telefon: ${order.phone || 'N/A'}
Inkluderat:
  - Inträde & Mat: JA
  - Extra Smörgås: ${order.hasExtraSandwich ? 'JA (+30 SEK)' : 'NEJ'}
Totalt betalt: ${order.totalAmount} SEK via Swish

VISA UPP DIN QR-KOD VID ANKOMST:
1. Vid entrén scannar personalen din kod för att släppa in dig.
2. Vid matutdelningen scannas koden igen för att du ska få din mat!

Öppna din digitala biljett här:
${ticketUrl}
--------------------------------------------------
Vi ser fram emot att träffa dig!
Vänliga hälsningar,
Föreningen
    `.trim();

    const emailRecord = {
      id: 'EMAIL-' + Date.now(),
      to: order.email,
      recipientName: `${order.firstName} ${order.lastName}`,
      subject: emailSubject,
      text: emailBody,
      ticketUrl,
      qrDataUrl,
      ticketId: ticket.id,
      sentAt: new Date().toISOString()
    };

    this.sentEmails.unshift(emailRecord);
    console.log(`[Email Service] Confirmation email dispatched to ${order.email} (Ticket ${ticket.id})`);

    return emailRecord;
  }

  getSentEmails() {
    return this.sentEmails;
  }
}

module.exports = new EmailService();
