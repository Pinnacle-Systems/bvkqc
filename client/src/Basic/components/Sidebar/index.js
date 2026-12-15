import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, FileBarChart, LayoutDashboard, PanelLeftClose, PanelRightClose, Settings, Table, UserRoundPen } from 'lucide-react';
import './Sidebar.css';
import secureLocalStorage from 'react-secure-storage';
import { ArrowRightCircle, ArrowLeftCircle } from "lucide-react";
import { useGetMenuQuery } from '../../../redux/services/MenuServices';
import SidebarComponent from './SidebarComponent';
import { useNavigate } from 'react-router-dom';

const Sidebar = ({ isOpen, setIsOpen, isMainDropdownOpen, setIsMainDropdownOpen }) => {
  const navigate = useNavigate()
  const [name, setName] = useState("");
  // Menus come from the backend (PageGroup + Page tables): GET /menu/:type returns the active groups of that
  // PageType with their active pages (role permission applied). Fetched once on load and kept in the RTK Query cache.
  const sessionKey = sessionStorage.getItem("sessionId");
  let isAdmin = false;
  try {
    isAdmin = !!JSON.parse(secureLocalStorage.getItem(sessionKey + "defaultAdmin"));
  } catch (e) {
    isAdmin = false;
  }
  const roleId = secureLocalStorage.getItem(sessionKey + "userRoleId");
  const skipMenu = !isAdmin && !roleId;
  const mastersMenu = useGetMenuQuery({ type: "Masters", roleId, isAdmin }, { skip: skipMenu });
  const transactionsMenu = useGetMenuQuery({ type: "Transactions", roleId, isAdmin }, { skip: skipMenu });
  const reportsMenu = useGetMenuQuery({ type: "Reports", roleId, isAdmin }, { skip: skipMenu });

  const headers = [
    {
      heading: 'Masters',
      logo: <Table size={24} />,
      menu: mastersMenu,
    },
    {
      heading: 'Transactions',
      logo: <PanelLeftClose size={24} />,
      menu: transactionsMenu,
    },
    {
      heading: 'Reports',
      logo: <FileBarChart size={24} />,
      menu: reportsMenu,
    },
  ]

  return (
    <>
      {/* Toggle Button */}
      <div
        onClick={() => {
          if (isOpen && isMainDropdownOpen) {
            setIsOpen(false);
            setIsMainDropdownOpen(false);
          }
          setIsOpen(!isOpen);
        }}
        className="fixed z-[99] top-[28.5%] left-0 bg-[#495057] text-white w-8 h-12 flex items-center justify-center rounded-r-xl shadow-lg cursor-pointer transition-all duration-300 hover:bg-[#343A40] hover:shadow-xl hover:w-9"
      >
        {isOpen ? (
          <ArrowLeftCircle size={22} className="text-white transition-all duration-300" />
        ) : (
          <ArrowRightCircle size={22} className="text-white transition-all duration-300" />
        )}
      </div>
      
      {isOpen && (
        <div
          className={`fixed z-[999] top-[16.5%] left-[1.5rem] bg-[#343A40] text-white w-[80px] ${
            isMainDropdownOpen ? "h-[450px]" : "h-auto"
          } rounded-xl py-4 flex flex-col items-center shadow-xl transition-all duration-300`}
        >
          <div
            className="text-white hover:bg-white/10 cursor-pointer mb-4 flex flex-col items-center p-2 rounded-lg w-full transition-colors"
            onClick={() => navigate("/home")}
          >
            <LayoutDashboard size={22} className="mb-1" />
            <span className="text-xs text-center font-medium">Dashboard</span>
          </div>

          {headers.map((ele, index) => (
            <div
              key={index}
              onClick={(e) => {
                // Keep the click from reaching Home's "click anywhere closes the sidebar" handler
                e.stopPropagation();
                setIsMainDropdownOpen(true);
                setName(ele.heading);
              }}
              className={`hover:bg-white/10 cursor-pointer my-1 flex flex-col items-center p-2 rounded-lg w-full transition-colors ${
                name === ele.heading ? 'bg-white/15' : ''
              }`}
            >
              {React.cloneElement(ele.logo, { className: "mb-1" })}
              <span className="text-xs text-center font-medium">{ele.heading}</span>
            </div>
          ))}
        </div>
      )}

      <div className="my-0">
        <ul className='my-0 flex flex-col'>
          {headers.map((ele, index) => {
            return (
              <div key={index}>
                <li>
                  {name === ele.heading && (
                    <SidebarComponent 
                      setIsOpen={setIsOpen} 
                      groups={ele.menu.data?.data}
                      loading={ele.menu.isLoading}
                      error={ele.menu.isError || ele.menu.data?.statusCode === 1}
                      isMainDropdownOpen={isMainDropdownOpen} 
                      setIsMainDropdownOpen={setIsMainDropdownOpen} 
                    />
                  )}
                </li>
              </div>
            )
          })}
        </ul>
      </div>
    </>
  )
}

export default Sidebar