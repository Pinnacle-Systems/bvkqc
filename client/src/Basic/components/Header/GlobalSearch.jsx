import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useDispatch } from "react-redux";
import secureLocalStorage from "react-secure-storage";
import useOutsideClick from "../../../CustomHooks/handleOutsideClick";
import { push } from "../../../redux/features/opentabs";

// Header search over the pages the logged-in user may open. `pages` is the Header's permission-filtered
// page list (admin: all active pages; others: role pages with read access), so nothing is hard-coded here.
// Picking a result opens it the same way the sidebar does: push the page as a tab and remember it as the current page.
const GlobalSearch = ({ pages = [] }) => {
  const dispatch = useDispatch();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useOutsideClick(() => setOpen(false));

  const results = useMemo(() => {
    const text = term.trim().toLowerCase();
    const seen = new Set();
    return pages
      .filter((page) => {
        // like the sidebar: a page without a link cannot be opened
        if (!page?.link || seen.has(page.id)) return false;
        seen.add(page.id);
        return !text || page.name?.toLowerCase().includes(text);
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [pages, term]);

  const openPage = (page) => {
    dispatch(push(page));
    secureLocalStorage.setItem(sessionStorage.getItem("sessionId") + "currentPage", page.id);
    setOpen(false);
    setTerm("");
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") setOpen(false);
    if (event.key === "Enter" && results.length > 0) openPage(results[0]);
  };

  return (
    <div ref={ref} className="relative w-[150px] sm:w-[200px] md:w-[240px]">
      <input
        type="text"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="Global Search..."
        className="w-full pl-3 pr-8 py-1 text-xs text-gray-700 bg-white rounded-full border border-gray-200 outline-none focus:ring-1 focus:ring-indigo-400 transition-all"
      />
      <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />

      {open && (
        <ul className="absolute left-0 top-full mt-1 w-full min-w-[220px] max-h-[260px] overflow-y-auto bg-white border border-gray-200 rounded-md shadow-lg z-50 py-1">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-xs text-gray-500">No matching masters</li>
          ) : (
            results.map((page) => (
              <li
                key={page.id}
                onClick={() => openPage(page)}
                className="px-3 py-1.5 text-[11px] font-medium text-gray-700 uppercase cursor-pointer hover:bg-indigo-50 hover:text-indigo-700"
              >
                {page.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};

export default GlobalSearch;
