import frappe

@frappe.whitelist()
@frappe.validate_and_sanitize_search_inputs
def get_pick_up_location(doctype, txt, searchfield, start, page_len, filters):
    items = filters.get("items") or []
    pick_up_location = frappe.db.get_all(
        "Item Supplier",
        filters={
            "parent": ["in", items]
        },
        fields=["pick_up_location"],
        distinct=True
    )

    return pick_up_location
   
