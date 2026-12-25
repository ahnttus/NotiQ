import type {
  CheckoutState,
  KnowledgeBaseRecord,
  ProductRecord,
} from '../../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../db/supabase.ts';
import type { Env } from '../env.ts';
import {
  sendMessengerButtons,
  sendMessengerImage,
  sendMessengerQuickReplies,
  sendMessengerText,
} from '../meta/send-message.ts';
import { log } from '../utils/logger.ts';
import { saveMessage, setCheckoutState } from './conversation.ts';
import { createHandoff } from './handoff.ts';
import { createOrderFromAiData } from './order.ts';

const GREETING_TRIGGERS = new Set([
  'xin chào',
  'chào',
  'chào shop',
  'hello',
  'hi',
  'menu',
  'bắt đầu',
  'bat dau',
]);

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

async function sendAndRecordText(
  env: Env,
  db: SupabaseRestClient | null,
  conversationId: string | null,
  pageId: string,
  psid: string,
  text: string,
): Promise<void> {
  const sent = await sendMessengerText(env, pageId, psid, text);
  if (sent.ok && db && conversationId) {
    await saveMessage(db, conversationId, 'outbound', text, sent.messageId);
  }
}

export async function sendWelcomeMenu(
  env: Env,
  db: SupabaseRestClient | null,
  conversationId: string | null,
  pageId: string,
  psid: string,
): Promise<void> {
  const text =
    '☀️ Xin chào!\nChào mừng bạn đến với NotiQ Studio ✨\n\nBạn cần hỗ trợ gì hôm nay ạ? Hãy chọn bên dưới hoặc nhắn trực tiếp cho shop nhé 😘';
  const sent = await sendMessengerButtons(env, pageId, psid, text, [
    { title: 'Xem sản phẩm 👕', payload: 'VIEW_PRODUCTS' },
    { title: 'Xem bảng size 📏', payload: 'VIEW_SIZE' },
    { title: 'Tư vấn trực tiếp 📞', payload: 'HUMAN_SUPPORT' },
  ]);
  if (sent.ok && db && conversationId) {
    await saveMessage(db, conversationId, 'outbound', text, sent.messageId);
  }
}

export async function sendProductDetail(
  env: Env,
  db: SupabaseRestClient | null,
  conversationId: string | null,
  pageId: string,
  psid: string,
  product: ProductRecord,
): Promise<void> {
  const stockLabel =
    product.stock_status === 'out_of_stock'
      ? 'Tạm hết hàng'
      : product.stock_status === 'low_stock'
        ? 'Sắp hết hàng'
        : 'Còn hàng';

  const detailText = [
    `🛍️ ${product.name}`,
    product.description ? `\n${product.description}` : '',
    `\n💰 Giá: ${Number(product.price).toLocaleString('vi-VN')} ${product.currency}`,
    `📦 Tình trạng: ${stockLabel}`,
  ]
    .filter(Boolean)
    .join('\n');

  await sendAndRecordText(env, db, conversationId, pageId, psid, detailText);

  if (product.image_url) {
    await sendMessengerImage(env, pageId, psid, product.image_url);
  }

  const promptText = 'Bạn muốn đặt ngay sản phẩm này hay xem thêm thông tin ạ?';
  const sent = await sendMessengerButtons(env, pageId, psid, promptText, [
    { title: '🛒 Mua ngay', payload: `BUY:${product.id}` },
    { title: '📏 Xem size', payload: 'VIEW_SIZE' },
    { title: '⬅️ Quay lại', payload: 'VIEW_PRODUCTS' },
  ]);
  if (sent.ok && db && conversationId) {
    await saveMessage(db, conversationId, 'outbound', promptText, sent.messageId);
  }
}

export async function handleGuidedFlow(params: {
  env: Env;
  db: SupabaseRestClient | null;
  conversationId: string | null;
  customerId: string | null;
  checkoutState: CheckoutState | null;
  pageId: string;
  psid: string;
  text: string;
  payload: string | null;
  products: ProductRecord[];
  knowledge: KnowledgeBaseRecord[];
}): Promise<boolean> {
  const {
    env,
    db,
    conversationId,
    customerId,
    checkoutState,
    pageId,
    psid,
    text,
    payload,
    products,
    knowledge,
  } = params;

  const lower = text.trim().toLowerCase();
  const cmd = payload || '';

  // Cancel checkout anytime
  if (cmd === 'CANCEL_ORDER' || (checkoutState && (lower === 'hủy' || lower === 'huy' || lower === 'cancel'))) {
    await setCheckoutState(db, conversationId, null);
    await sendAndRecordText(
      env,
      db,
      conversationId,
      pageId,
      psid,
      'Dạ mình đã hủy thao tác đặt đơn hiện tại. Bạn có thể chọn lại sản phẩm khác bất cứ lúc nào nhé!',
    );
    await sendWelcomeMenu(env, db, conversationId, pageId, psid);
    return true;
  }

  // Welcome / Menu triggers
  if (
    cmd === 'GET_STARTED' ||
    cmd === 'MENU_HOME' ||
    (!checkoutState && GREETING_TRIGGERS.has(lower))
  ) {
    await setCheckoutState(db, conversationId, null);
    await sendWelcomeMenu(env, db, conversationId, pageId, psid);
    return true;
  }

  // View products catalog
  if (cmd === 'VIEW_PRODUCTS' || (!checkoutState && lower === 'xem sản phẩm')) {
    await setCheckoutState(db, conversationId, null);
    if (products.length === 0) {
      await sendAndRecordText(
        env,
        db,
        conversationId,
        pageId,
        psid,
        'Hiện tại shop chưa cập nhật sản phẩm mới. Bạn vui lòng nhắn tin để nhân viên tư vấn trực tiếp nhé!',
      );
      return true;
    }

    const listText = [
      '👕 Các sản phẩm hiện có tại NotiQ Studio:',
      ...products
        .slice(0, 10)
        .map((p, idx) => `${idx + 1}. ${p.name} — ${Number(p.price).toLocaleString('vi-VN')} ${p.currency}`),
      '\nAnh/chị bấm chọn sản phẩm bên dưới để xem chi tiết nhé ạ!',
    ].join('\n');

    const sent = await sendMessengerQuickReplies(
      env,
      pageId,
      psid,
      listText,
      products.slice(0, 13).map((p) => ({
        title: p.name.slice(0, 20),
        payload: `PRODUCT:${p.id}`,
      })),
    );
    if (sent.ok && db && conversationId) {
      await saveMessage(db, conversationId, 'outbound', listText, sent.messageId);
    }
    return true;
  }

  // View size / FAQ guide
  if (cmd === 'VIEW_SIZE' || (!checkoutState && lower === 'xem bảng size')) {
    const sizeEntry = knowledge.find((k) =>
      `${k.title} ${k.content}`.toLowerCase().includes('size'),
    );
    const sizeText = sizeEntry
      ? `📏 ${sizeEntry.title}:\n${sizeEntry.content}`
      : '📏 Shop hỗ trợ tư vấn size chi tiết theo chiều cao & cân nặng. Bạn nhắn chiều cao/cân nặng để shop chọn size chuẩn nhất nhé!';
    const sent = await sendMessengerButtons(env, pageId, psid, sizeText, [
      { title: 'Xem sản phẩm 👕', payload: 'VIEW_PRODUCTS' },
      { title: 'Tư vấn trực tiếp 📞', payload: 'HUMAN_SUPPORT' },
    ]);
    if (sent.ok && db && conversationId) {
      await saveMessage(db, conversationId, 'outbound', sizeText, sent.messageId);
    }
    return true;
  }

  // Human support button
  if (cmd === 'HUMAN_SUPPORT' || (!checkoutState && lower === 'tư vấn trực tiếp')) {
    await setCheckoutState(db, conversationId, null);
    const msgText =
      'Dạ mình đã kết nối với nhân viên tư vấn của NotiQ Studio. Bạn đợi một chút, nhân viên sẽ phản hồi ngay nhé! 📞';
    await sendAndRecordText(env, db, conversationId, pageId, psid, msgText);
    if (db && conversationId) {
      await createHandoff(db, conversationId, 'Khách chọn Tư vấn trực tiếp từ menu');
    }
    return true;
  }

  // Select specific product
  if (cmd.startsWith('PRODUCT:')) {
    const productId = cmd.slice('PRODUCT:'.length);
    const product = products.find((p) => p.id === productId);
    if (product) {
      await sendProductDetail(env, db, conversationId, pageId, psid, product);
      return true;
    }
  }

  // Start guided checkout
  if (cmd.startsWith('BUY:')) {
    const productId = cmd.slice('BUY:'.length);
    const product = products.find((p) => p.id === productId);
    if (!product) {
      await sendAndRecordText(
        env,
        db,
        conversationId,
        pageId,
        psid,
        'Sản phẩm này hiện không còn khả dụng. Bạn chọn giúp shop sản phẩm khác nhé!',
      );
      return true;
    }

    await setCheckoutState(db, conversationId, {
      step: 'name',
      product_id: product.id,
      product_name: product.name,
      quantity: 1,
    });
    await sendAndRecordText(
      env,
      db,
      conversationId,
      pageId,
      psid,
      `Bạn vui lòng cho shop biết họ và tên người nhận nhé 😊\n(Gõ "hủy" nếu muốn thoát đặt đơn)`,
    );
    return true;
  }

  // Active guided checkout steps
  if (checkoutState) {
    if (checkoutState.step === 'name') {
      if (text.trim().length < 2) {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Bạn vui lòng nhập đầy đủ họ và tên người nhận giúp shop nhé 😊',
        );
        return true;
      }
      await setCheckoutState(db, conversationId, {
        ...checkoutState,
        step: 'phone',
        customer_name: text.trim(),
      });
      await sendAndRecordText(
        env,
        db,
        conversationId,
        pageId,
        psid,
        'Bạn vui lòng nhập số điện thoại khi nhận hàng giúp shop nha 📞',
      );
      return true;
    }

    if (checkoutState.step === 'phone') {
      if (!isValidPhone(text)) {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Số điện thoại chưa đúng định dạng (cần 8–15 chữ số). Bạn nhập lại giúp shop nhé 📞',
        );
        return true;
      }
      await setCheckoutState(db, conversationId, {
        ...checkoutState,
        step: 'email',
        customer_phone: text.trim(),
      });
      await sendAndRecordText(
        env,
        db,
        conversationId,
        pageId,
        psid,
        'Bạn vui lòng nhập email nhận thông báo đơn hàng giúp shop nha 📧',
      );
      return true;
    }

    if (checkoutState.step === 'email') {
      if (!isValidEmail(text)) {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Email chưa đúng định dạng (ví dụ: ten@gmail.com). Bạn nhập lại giúp shop nhé 📧',
        );
        return true;
      }
      await setCheckoutState(db, conversationId, {
        ...checkoutState,
        step: 'address',
        customer_email: text.trim(),
      });
      await sendAndRecordText(
        env,
        db,
        conversationId,
        pageId,
        psid,
        'Bạn vui lòng nhập địa chỉ nhận hàng giúp shop nha 📍',
      );
      return true;
    }

    if (checkoutState.step === 'address') {
      if (text.trim().length < 4) {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Địa chỉ hơi ngắn, bạn ghi rõ số nhà/đường/quận/tỉnh giúp shop nha 📍',
        );
        return true;
      }
      await setCheckoutState(db, conversationId, {
        ...checkoutState,
        step: 'payment',
        shipping_address: text.trim(),
      });
      const payPrompt = 'Bạn muốn thanh toán theo hình thức nào ạ? 💸';
      const sent = await sendMessengerButtons(env, pageId, psid, payPrompt, [
        { title: '💵 COD', payload: 'PAY:COD' },
        { title: '🏦 Chuyển khoản', payload: 'PAY:Chuyển khoản' },
        { title: '⏳ Cập nhật sau', payload: 'PAY:Cập nhật sau' },
      ]);
      if (sent.ok && db && conversationId) {
        await saveMessage(db, conversationId, 'outbound', payPrompt, sent.messageId);
      }
      return true;
    }

    if (checkoutState.step === 'payment') {
      const method = cmd.startsWith('PAY:')
        ? cmd.slice('PAY:'.length)
        : text.trim() || 'Cập nhật sau';

      await setCheckoutState(db, conversationId, {
        ...checkoutState,
        step: 'confirm',
        payment_method: method,
      });

      const product = products.find((p) => p.id === checkoutState.product_id);
      const unitPrice = product ? Number(product.price) : 0;
      const totalText = unitPrice > 0 ? `${(unitPrice * checkoutState.quantity).toLocaleString('vi-VN')} VND` : 'Theo giá shop';

      const confirmText = [
        `💸 Bạn đã chọn: ${method}`,
        `🛍️ Sản phẩm: ${checkoutState.product_name} x${checkoutState.quantity} (${totalText})`,
        `📍 Giao tới: ${checkoutState.shipping_address}`,
        '\nShop sẽ nhắn xác nhận đơn trước khi gửi hàng ạ 🥰',
      ].join('\n');

      const sent = await sendMessengerButtons(env, pageId, psid, confirmText, [
        { title: '✅ Xác nhận đơn', payload: 'CONFIRM_ORDER' },
        { title: '❌ Hủy đơn', payload: 'CANCEL_ORDER' },
      ]);
      if (sent.ok && db && conversationId) {
        await saveMessage(db, conversationId, 'outbound', confirmText, sent.messageId);
      }
      return true;
    }

    if (checkoutState.step === 'confirm' && (cmd === 'CONFIRM_ORDER' || lower.includes('xác nhận'))) {
      if (!db) {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Hệ thống chưa kết nối cơ sở dữ liệu để lưu đơn. Bạn vui lòng đợi nhân viên hỗ trợ nhé!',
        );
        return true;
      }

      const orderResult = await createOrderFromAiData(db, {
        conversationId,
        customerId,
        products,
        orderData: {
          customer_name: checkoutState.customer_name || 'Khách hàng',
          customer_phone: checkoutState.customer_phone || '',
          customer_email: checkoutState.customer_email || '',
          shipping_address: checkoutState.shipping_address || '',
          payment_method: checkoutState.payment_method || 'Cập nhật sau',
          note: 'Đặt qua nút Mua ngay trên Messenger',
          items: [{ name: checkoutState.product_name, quantity: checkoutState.quantity }],
        },
      });

      await setCheckoutState(db, conversationId, null);

      if (orderResult.ok && orderResult.order) {
        const o = orderResult.order;
        log('info', 'order_created_guided', { orderCode: o.order_code, totalAmount: o.total_amount });
        const receipt = [
          '🎉 Cảm ơn anh/chị đã đặt hàng tại NotiQ Studio.',
          '',
          '📋 THÔNG TIN ĐƠN HÀNG',
          `🧾 Mã đơn: ${o.order_code}`,
          `👤 Họ tên: ${o.customer_name}`,
          `📞 Số điện thoại: ${o.customer_phone}`,
          `📧 Email: ${o.customer_email}`,
          `📍 Địa chỉ: ${o.shipping_address}`,
          `🛍️ Sản phẩm: ${o.items.map((it) => `${it.name} x${it.quantity}`).join(', ')}`,
          `💰 Tổng tạm tính: ${Number(o.total_amount).toLocaleString('vi-VN')} ${o.currency}`,
          `💳 Thanh toán: ${o.payment_method}`,
          '',
          '✅ Đơn hàng đã được ghi nhận.',
          'Shop sẽ liên hệ xác nhận trong thời gian sớm nhất ạ 🥰',
        ].join('\n');
        await sendAndRecordText(env, db, conversationId, pageId, psid, receipt);
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          '✨ Cảm ơn khách iu đã tin tưởng lựa chọn NotiQ Studio ạ! Chúc bạn một ngày tốt lành 🥰',
        );
      } else {
        await sendAndRecordText(
          env,
          db,
          conversationId,
          pageId,
          psid,
          'Rất tiếc mình chưa ghi nhận được đơn hàng tự động. Nhân viên sẽ kiểm tra và xác nhận lại giúp bạn nhé!',
        );
      }
      return true;
    }
  }

  return false;
}
