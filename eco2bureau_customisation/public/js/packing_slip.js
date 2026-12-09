frappe.ui.form.on("Packing Slip", {
    refresh: function(frm) {
        if (frm.doc.docstatus == 1) {

            frm.add_custom_button(__("Purchase Order"), function() {
                frappe.new_doc("Purchase Order", {}, function(po) {
                    po.items = [];

                    (frm.doc.items || []).forEach(function(ps_item) {
                        let po_item = frappe.model.add_child(
                            po, "Purchase Order Item", "items"
                        );

                        po_item.item_code = ps_item.item_code;
                        po_item.item_name = ps_item.item_name;
                        po_item.description = ps_item.description;
                        po_item.qty = ps_item.qty;
                        po_item.uom = ps_item.stock_uom;
                        po_item.stock_uom = ps_item.stock_uom;
                        po_item.conversion_factor = 1;
                        po_item.schedule_date = frappe.datetime.nowdate();
                    });
                });
            }, __("Create"));

            frm.add_custom_button(__("Sales Order"), function() {
                frappe.new_doc("Sales Order", {}, function(so) {
                    so.items = [];

                    (frm.doc.items || []).forEach(function(ss_item) {
                        let so_item = frappe.model.add_child(
                            so, "Sales Order Item", "items"
                        );

                        so_item.item_code = ss_item.item_code;
                        so_item.item_name = ss_item.item_name;
                        so_item.description = ss_item.description;
                        so_item.qty = ss_item.qty;
                        so_item.uom = ss_item.stock_uom;
                        so_item.stock_uom = ss_item.stock_uom;
                        so_item.conversion_factor = 1;
                        so_item.delivery_date = frappe.datetime.nowdate();
                    });
                });
            }, __("Create"));

        }
    }
});