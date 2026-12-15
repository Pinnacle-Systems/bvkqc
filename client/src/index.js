import React from 'react';
import ReactDOM from 'react-dom/client';
import Routing from './Route';
import "./index.css";
import 'react-toastify/dist/ReactToastify.css';
import { ToastContainer } from 'react-toastify';
import store from './redux/store';
import { ConfirmDialogHost } from './ReusableComponents/ConfirmDialog';
import { Provider } from 'react-redux';
import { Font } from '@react-pdf/renderer'

Font.register({
  family: 'Times-Roman',
  src: '/fonts/times new roman.ttf',


})
Font.register({
  family: 'Times-Bold',
  src: '/fonts/times new roman bold.ttf',
})

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <>
    <Provider store={store}>
      <Routing />
    </Provider>

    <ToastContainer
      position="top-right"
      autoClose={100}
      hideProgressBar
      newestOnTop={false}
      closeOnClick={false}
    />
    <ConfirmDialogHost />
  </>
);
