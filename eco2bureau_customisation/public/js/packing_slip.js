async function filter_items_by_pickup_location(frm) {
    if (!frm.doc.pickup_location || !frm.doc.items?.length) {
        return;
    }

    if (frm._filtering_pickup_items) return;

    frm._filtering_pickup_items = true;

    try {
        const pickup_location = frm.doc.pickup_location;

        const original_items = [...frm.doc.items];

        const results = await Promise.all(
            original_items.map(async (row) => {
                const item_doc = await frappe.db.get_doc(
                    "Item",
                    row.item_code
                );

                const supplier_items = item_doc.supplier_items || [];

                const has_pickup_location = supplier_items.some(supplier => {
                    return supplier.supplier === pickup_location  && supplier.active == 1;
                        
                });

                console.log({
                    item: row.item_code,
                    pickup_location: pickup_location,
                    suppliers: supplier_items,
                    matched: has_pickup_location
                });

                return {
                    row: row,
                    matched: has_pickup_location
                };
            })
        );
        const valid_items = results
            .filter(result => result.matched)
            .map(result => result.row);
        frm.doc.items = valid_items;
        valid_items.forEach((row, index) => {
            row.idx = index + 1;
        });

        frm.refresh_field("items");

    } catch (error) {
        console.error("Error filtering items:", error);
    } finally {
        frm._filtering_pickup_items = false;
    }
}

async function add_custom_buttons(frm){
    if (frm.doc.docstatus == 1 && !['Office', 'Warehouse'].includes(frm.doc.pickup_location)) {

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

frappe.ui.form.on("Packing Slip", {
    onload_post_render: function(frm) {
        setTimeout(() => {
            filter_items_by_pickup_location(frm);
        }, 1000);
    },
    pickup_location: function(frm) {
        setTimeout(() => {
            filter_items_by_pickup_location(frm);
        }, 1000);
    },
    validate: function(frm) {
        filter_items_by_pickup_location(frm);
    },
    refresh: function(frm) {
        add_custom_buttons(frm);
    }
});