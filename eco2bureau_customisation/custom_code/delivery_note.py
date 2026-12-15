import frappe

@frappe.whitelist()
def get_pick_up_location(doctype, txt, searchfield, start, page_len, filters):
    items = filters.get("items") or []

    if not items:
        return []

    suppliers = frappe.db.sql("""
        SELECT DISTINCT
            s.name,
            s.supplier_name
        FROM `tabItem Supplier` i
        INNER JOIN `tabSupplier` s ON s.name = i.supplier
        WHERE i.parent IN %(items)s AND i.active = 1
        AND (
            s.name LIKE %(txt)s
            OR s.supplier_name LIKE %(txt)s
        )
        ORDER BY s.supplier_name
        LIMIT %(start)s, %(page_len)s
    """, {
        "items": tuple(items),
        "txt": f"%{txt}%",
        "start": start,
        "page_len": page_len
    })

    return suppliers