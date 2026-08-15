// ============================================================
// RANJIT ELECTRONICS - WhatsApp Integration
// Handles: order quotes and repair form messages
// WhatsApp Number: 9832249819
// ============================================================

const WA_NUMBER = '919832249819';

// ============================================================
// BUILD ORDER QUOTE MESSAGE
// ============================================================
function buildOrderQuoteMessage(cartItems, customerDetails, deliveryOption) {
  const shopConfig = window.SHOP_CONFIG || { name: 'Ranjit Electronics' };
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  let itemsText = '';
  let subtotal = 0;
  cartItems.forEach((item, idx) => {
    const lineTotal = item.price * item.qty;
    subtotal += lineTotal;
    itemsText += `${idx + 1}. *${item.name}*\n`;
    itemsText += `   Category: ${item.category}\n`;
    if (item.itemCode) itemsText += `   Code: ${item.itemCode}\n`;
    itemsText += `   Qty: ${item.qty} x ₹${item.price} = *₹${lineTotal}*\n\n`;
  });

  const deliveryCharge = deliveryOption ? deliveryOption.charge : 60;
  const deliveryLabel = deliveryOption ? deliveryOption.label : 'Standard Delivery';
  const deliveryDays = deliveryOption ? deliveryOption.days : '5-7 Business Days';
  const grandTotal = subtotal + deliveryCharge;

  const message = `🛒 *NEW ORDER QUOTE REQUEST*
━━━━━━━━━━━━━━━━━━━━━━
📅 Date: ${dateStr} at ${timeStr}
━━━━━━━━━━━━━━━━━━━━━━

📦 *ORDER ITEMS:*
${itemsText}
━━━━━━━━━━━━━━━━━━━━━━
💰 *PRICE SUMMARY:*
   Subtotal: ₹${subtotal}
   Delivery (${deliveryLabel}): ₹${deliveryCharge}
   Estimated Delivery: ${deliveryDays}
   *GRAND TOTAL: ₹${grandTotal}*
━━━━━━━━━━━━━━━━━━━━━━

👤 *CUSTOMER DETAILS:*
   Name: ${customerDetails.name}
   Address: ${customerDetails.address}
   Pincode: ${customerDetails.pincode}
   Contact: ${customerDetails.contact}
   ${customerDetails.alternate ? `Alternate: ${customerDetails.alternate}` : ''}
   ${customerDetails.email ? `Email: ${customerDetails.email}` : ''}
━━━━━━━━━━━━━━━━━━━━━━
_Sent from Ranjit Electronics Website_`;

  return message;
}

// ============================================================
// SEND ORDER TO WHATSAPP
// ============================================================
function sendOrderToWhatsApp(cartItems, customerDetails, deliveryOption) {
  const message = buildOrderQuoteMessage(cartItems, customerDetails, deliveryOption);
  const encoded = encodeURIComponent(message);
  const url = `https://wa.me/${WA_NUMBER}?text=${encoded}`;
  window.open(url, '_blank');
}

// ============================================================
// BUILD REPAIR REQUEST MESSAGE
// ============================================================
function buildRepairMessage(repairDetails) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const message = `🔧 *NEW REPAIR REQUEST*
━━━━━━━━━━━━━━━━━━━━━━
📅 Date: ${dateStr} at ${timeStr}
━━━━━━━━━━━━━━━━━━━━━━

📱 *DEVICE DETAILS:*
   Device Type: ${repairDetails.deviceType}
   Brand/Model: ${repairDetails.brandModel}
   Issue Description: ${repairDetails.issue}
   ${repairDetails.serialNo ? `Serial/Model No: ${repairDetails.serialNo}` : ''}
━━━━━━━━━━━━━━━━━━━━━━

👤 *CUSTOMER DETAILS:*
   Name: ${repairDetails.name}
   Contact: ${repairDetails.contact}
   ${repairDetails.alternate ? `Alternate: ${repairDetails.alternate}` : ''}
   ${repairDetails.email ? `Email: ${repairDetails.email}` : ''}
   Address: ${repairDetails.address}
   Pincode: ${repairDetails.pincode}
━━━━━━━━━━━━━━━━━━━━━━

📦 *COURIER DETAILS:*
   Preferred Courier: ${repairDetails.courier || 'Any'}
   ${repairDetails.courierTracking ? `Tracking No: ${repairDetails.courierTracking}` : ''}
━━━━━━━━━━━━━━━━━━━━━━

📝 *Additional Notes:*
${repairDetails.notes || 'None'}
━━━━━━━━━━━━━━━━━━━━━━
_Sent from Ranjit Electronics Repair Form_

*Please send device to:*
Srija Apartment, Karangapara Road,
Durgapur Station Bazar, Durgapur 713201`;

  return message;
}

// ============================================================
// SEND REPAIR REQUEST TO WHATSAPP
// ============================================================
function sendRepairToWhatsApp(repairDetails) {
  const message = buildRepairMessage(repairDetails);
  const encoded = encodeURIComponent(message);
  const url = `https://wa.me/${WA_NUMBER}?text=${encoded}`;
  window.open(url, '_blank');
}

// Expose globally
window.sendOrderToWhatsApp = sendOrderToWhatsApp;
window.sendRepairToWhatsApp = sendRepairToWhatsApp;
window.buildOrderQuoteMessage = buildOrderQuoteMessage;