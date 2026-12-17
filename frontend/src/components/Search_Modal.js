import React, { useEffect, useState } from "react";
import Modal from "react-bootstrap/Modal";
import { Button } from "react-bootstrap";
import { useSearchParams } from "react-router-dom";
// import Select from "react-select";
// import axios from "axios";
import { useSelector, useDispatch } from "react-redux";
import { filterCardNo, filterProcessNo } from "../redux/filter/filterActions";
// import { toast } from "react-toastify";
function Search_Modal({ showModal, setShowModal, workDetail, itemId }) {
  const plantNameUpper = (process.env.REACT_APP_PLANT || "").toUpperCase();
  const isUtilityOrFacility = plantNameUpper.includes("UTIL") || plantNameUpper.includes("FACIL");
  console.log(showModal)
  // const [isOpen, setIsOpen] = useState(true)
  const handleClose = () => {
    // setIsOpen(false)
    setShowModal(false);
  };
  const dispatch = useDispatch()
  const { pS, processNo: currentProcessNo, cardNo: currentCardNo } = useSelector((state) => state.filters);
  const [selectedFile, setSelectedFile] = useState("");
  const [image, setImage] = useState("");
  const selectedFileHandler = (e) => {
    setSelectedFile(e.target.files[0]);
  };
  let info = {};
  const [searchParams] = useSearchParams();
  for (const e of searchParams.entries()) {
    let [f, v] = e;
    info[f] = v;
  }
  const { line, processNo } = info;
  const auth = useSelector((state) => state.auth);
  // const user = auth.loading === false    
  //   ? auth.user._id
  //   : null;
  // const [abnormality, setAbnormality] = useState("");
  // const [countermeasure, setCountermeasure] = useState("");
  // const [target, setTarget] = useState("");
  const [op, setOP] = useState(currentProcessNo || "");
  const [cardNo, setCardNo] = useState(currentCardNo || "");

  useEffect(() => {
    if (showModal) {
      setOP(currentProcessNo || "");
      setCardNo(currentCardNo || "");
    }
  }, [showModal, currentProcessNo, currentCardNo]);
  // const [spare, setSpare] = useState("");
  // const [status, setStatus] = useState("pending");
  // const [remarks, setRemarks] = useState();
  // const options = [
  //   { value: "pending", label: "Pending" },
  //   { value: "inprogress", label: "Inprogress" },
  //   { value: "complete", label: "Complete" },
  // ];
  // const uploadImage = (e) => {
  //   e.preventDefault();
  //   const formData = new FormData();
  //   // formData.append("_id", _id);
  //   formData.append("image", selectedFile);
  //   axios
  //     .post(
  //       `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/abnormality/uploadImage`,
  //       formData,
  //       {
  //         headers: { "Content-Type": "Multipart/form-data" },
  //       }
  //     )
  //     .then((result) => {
  //       setImage(result.data.file.filename);
  //       if (result.data.success) {
  //         toast.success(
  //           `Image uploaded successfully, Name of file ${result.data.file.filename}`
  //         );
  //       }
  //     })
  //     .catch((err) => {
  //       console.log("error uploading image", err);
  //       toast.error(
  //         `Failed to upload Image, choose correct Image file with file extension .png/.jpg`
  //       );
  //     });
  // };
  const formHandler = (e) => {
    e.preventDefault();
    dispatch(filterProcessNo(op.trim()));
    dispatch(filterCardNo(cardNo.trim()));

    setShowModal(false);
    // axios
    //   .post(
    //     `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/abnormality/create`,
    //     {
    //       checkItem: itemId,
    //       abnormality,
    //       countermeasure,
    //       targetDate: target,
    //       pic,
    //       user,
    //       line,
    //       processNo,
    //       spare,
    //       status,
    //       image,
    //       pS
    //     }
    //     // , { withCredentials: true }
    //   )
    //   .then((result) => {
    //     toast.success("Saved Successfully");
    //     setShowModal(false);
    //   })
    //   .catch((err) => {
    //     console.log(err);
    //     toast.error("Please fill Abnormility Details");
    //   });
  };
  return (
    <Modal show={showModal} onHide={handleClose}>
      <Modal.Header closeButton>
        <Modal.Title>Search TBM/Smile cards</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div>
          {/* <div className="d-flex flex me-3 mb-2 ">
            <span className="mx-3">
              Line : <span className="h6">{line}</span>
            </span>
            <span className="mx-3">
              OP No : <span className="h6">{processNo}</span>
            </span>
            <span className="mx-3">
              Inspection Item : <span className="h6">{workDetail}</span>
            </span>
          </div> */}
          <form onSubmit={formHandler} className="form-group mx-3">
            {/* <label htmlFor="ab">
              <span className="text-danger">*</span>Abnormility Details
            </label>
            <textarea
              className="form-control"
              type="text"
              id="ab"
              value={abnormality}
              onChange={(e) => setAbnormality(e.target.value)}
              placeholder="Entry to be Compulsory for saving the record"
            /> */}
            {/* <label htmlFor="ac">Countermeasure</label>
            <textarea
              className="form-control"
              type="text"
              id="ac"
              value={countermeasure}
              onChange={(e) => setCountermeasure(e.target.value)}
            /> */}
            {/* <label htmlFor="spares">Spare Required</label>
            <input
              className="form-control"
              type="text"
              id="spares"
              // value={spare}
              // onChange={(e) => setSpare(e.target.value)}
            /> */}
            <div className="d-flex justify-content-betweem my-2">
              <div className="me-3 d-flex flex-column">
                <label className="me-1" htmlFor="op">
                  {isUtilityOrFacility ? "Equipment Name" : "OP number"}
                </label>
                <input
                  type="text"
                  id="op"
                  value={op}
                  onChange={(e) => setOP(e.target.value)}
                />
              </div>
              <div className="me-3 d-flex flex-column">
                <label className="me-1" htmlFor="cardNo">
                  Card number
                </label>
                <input
                  type="text"
                  id="cardNo"
                  value={cardNo}
                  onChange={(e) => setCardNo(e.target.value)}
                />
              </div>
              {/* <div className="mx-3 d-flex flex-column">
                <label className="me-1" htmlFor="target">
                  Target Date
                </label>
                <input
                  type="date"
                  id="target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </div> */}
            </div>
            {/* <div className="d-flex flex-column">
              <label htmlFor="status" className="me-2">
                Status
              </label>
              <Select
                className="d-inline"
                options={options}
                defaultValue={{ value: "pending", label: "Pending" }}
                menuPlacement="top"
                onChange={(e) => setStatus(e.value)}
              />
            </div> */}
            {/* <hr></hr> */}
            <div className="d-flex  justify-content-between mt-2">
              {/* <div className="imgTagCol mx-1">Image :</div> */}
              {/* <div className="secondCol ms-0">
                <div className="form-group">
                  <input
                    type="file"
                    id="uploadImage"
                    className="form-control"
                    onChange={selectedFileHandler}
                  />
                </div>
              </div> */}
              {/* <button
                className="btn btn-outline-primary me-1 "
                // onClick={uploadImage}
              >
                Save_Image
              </button> */}
            </div>
            {/* <div className="d-flex"> */}
            {/* <div className="me-2">Image Name:</div> */}
            {/* <div className="my-2">
              <input
                className="form-control"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="Image Name"
                disabled
              />
            </div> */}
            {/* </div> */}
          </form>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" type="button" onClick={handleClose}>
          Cancel
        </Button>
        <Button variant="primary" type="button" onClick={formHandler}>
          Search
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
export default Search_Modal;