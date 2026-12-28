import React, { useEffect, useRef, useState } from "react";
// import styles from "./styles/smilecard.module.css";
import axios from "axios";
import "./table.css";
import ShadcnSelect, { ClearableInput, normalizeFreqValues } from "./common/ShadcnSelect";
// import FlavorForm from "./MultipleOptions";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { useCookies } from "react-cookie";
import DatePicker from "react-date-picker";
import { Button, Col, Form, Row } from "react-bootstrap";
import { UTILITY_MASTER_MAP, FACILITY_MASTER_MAP, getActivePlantInfo } from "../config/plantEquipmentMaster";
import PdfAttachmentList, { parseFileList, validatePdfFiles } from "./common/PdfAttachmentList";

function parseImageList(val) {
  if (Array.isArray(val)) {
    return val
      .map((v) => String(v || "").trim())
      .filter((v) => v && v !== "undefined" && v !== "null");
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") return [];
    return trimmed
      .split(",")
      .map((v) => v.trim())
      .filter((v) => v && v !== "undefined" && v !== "null");
  }
  return [];
}

function SmileCardDetails({ list, image, setImage, setPdfs, onSaved }) {
  const [selectedFile, setSelectedFile] = useState("");
  const fileInputRef = useRef(null);
  const [selectedPdfFiles, setSelectedPdfFiles] = useState([]);
  const pdfInputRef = useRef(null);

  const [cookies] = useCookies(["token"]);
  const auth = useSelector((state) => state.auth);
  const authToken = auth.token || cookies.token || "";
  const { machineData } = useSelector((state) => state.machines);

  const { isUtility, isFacility, isUtilityOrFacility, masterMap } = getActivePlantInfo();

  let optionsLine = [];
  if (isUtility) {
    optionsLine = Object.keys(UTILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else if (isFacility) {
    optionsLine = Object.keys(FACILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else if (machineData?.machineData?.length > 0) {
    optionsLine = machineData.machineData.map((element) => ({ value: element.line, label: element.line }));
  } else {
    optionsLine = [
      { value: "Block", label: "Block Line" },
      { value: "Head", label: "Head Line" },
      { value: "Crank", label: "Crank Line" },
      { value: "Assembly", label: "Assembly Line" },
    ];
  }

  const level = auth.user ? auth.user.level : 0;

  const [labelUnits, setLabelUnits] = useState([{ m_lable: "", m_unit: "", m_criteria: "" }]);

  const handleAddLabelUnit = () => {
    setLabelUnits([...labelUnits, { m_lable: "", m_unit: "", m_criteria: "" }]);
  };

  const handleLabelUnitChange = (index, field, value) => {
    const newLabelUnits = [...labelUnits];
    newLabelUnits[index][field] = value;
    setLabelUnits(newLabelUnits);
  };

  const handleRemoveLabelUnit = (index) => {
    const newLabelUnits = labelUnits.filter((_, i) => i !== index);
    setLabelUnits(newLabelUnits);
  };

  const selectedFileHandler = (e) => {
    setSelectedFile(e.target.files?.[0] || "");
  };

  const selectedPdfHandler = (e) => {
    const check = validatePdfFiles(e.target.files);
    if (!check.valid) {
      toast.error(check.error);
      e.target.value = "";
      setSelectedPdfFiles([]);
      return;
    }
    setSelectedPdfFiles(check.files);
  };

  let {
    action,
    cardNo,
    criterion,
    cycle,
    d,
    images,
    pdfs,
    line,
    model,
    processNo,
    tool,
    workDetail,
    workOnePoint,
    categoryCtrl,
    commonItem,
    // createdAt,
    entryDate,
    holidayOperation,
    m,
    methodWssNo,
    pS,
    prepManHr,
    qualityOnePoint,
    rS,
    reason,
    remark,
    safetyOnePoint,
    w,
    wHr,
    workManpower,
    workTime,
    y,
    _id,
    m_spec,
    group,
    tlVerify,
    glVerify,
    amVerify,
    tlPic1,
    tlPic2,
    glPic1,
    glPic2,
  } = list;

  const extractUserId = (val) => {
    if (!val) return "";
    if (typeof val === "object" && val._id) return String(val._id);
    const str = String(val).trim();
    return str === "null" || str === "undefined" ? "" : str;
  };





  useEffect(() => {
    if (Array.isArray(m_spec) && m_spec.length) {
      setLabelUnits(m_spec)
    }

  }, [m_spec])
  const [actionNew, setActionNew] = useState(action == null ? "" : action);
  const [cardNoNew, setCardNoNew] = useState(cardNo == null ? "" : cardNo);
  const [groupNew, setGroupNew] = useState(group == null ? "" : group);
  const [tlVerifys, setVerifTL] = useState(tlVerify === true || String(tlVerify) === "true");
  const [glVerifys, setVerifGL] = useState(glVerify === true || String(glVerify) === "true");
  const [amVerifys, setVerifAM] = useState(amVerify === true || String(amVerify) === "true");
  const [tlPic1New, setTlPic1New] = useState(extractUserId(tlPic1));
  const [tlPic2New, setTlPic2New] = useState(extractUserId(tlPic2));
  const [glPic1New, setGlPic1New] = useState(extractUserId(glPic1));
  const [glPic2New, setGlPic2New] = useState(extractUserId(glPic2));
  const [tlApprovers, setTlApprovers] = useState([]);
  const [glApprovers, setGlApprovers] = useState([]);

  const savedTlPic1Id = extractUserId(tlPic1);
  const savedGlPic1Id = extractUserId(glPic1);
  const isTlPic1User = Boolean(
    auth.user?._id && savedTlPic1Id && String(auth.user._id) === savedTlPic1Id
  );
  const isGlPic1User = Boolean(
    auth.user?._id && savedGlPic1Id && String(auth.user._id) === savedGlPic1Id
  );

  useEffect(() => {
    setTlPic2New(extractUserId(tlPic2));
  }, [_id, tlPic2]);

  useEffect(() => {
    setGlPic2New(extractUserId(glPic2));
  }, [_id, glPic2]);

  useEffect(() => {
    const baseUrl = `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}`;
    axios
      .get(`${baseUrl}/user/approvers?role=tl`)
      .then((res) => setTlApprovers(res?.data?.approvers || []))
      .catch(() => setTlApprovers([]));
    axios
      .get(`${baseUrl}/user/approvers?role=gl`)
      .then((res) => setGlApprovers(res?.data?.approvers || []))
      .catch(() => setGlApprovers([]));
  }, []);
  const [categoryCtrlNew, setCategoryCtrlNew] = useState(
    categoryCtrl == null ? "" : categoryCtrl
  );
  const [commonItemNew, setCommonItemNew] = useState(
    commonItem == null ? "" : commonItem
  );
  // const [createdAtNew, setCreatedAtNew] = useState(
  //   commonItem === null ? "" : commonItem
  // );
  const [criterionNew, setCriterionNew] = useState(
    criterion == null ? "" : criterion
  );
  const [cycleNew, setCycleNew] = useState(cycle == null ? "" : cycle);
  const [dNew, setDNew] = useState(Array.isArray(d) && d.length ? d : [9999]);
  const [entryDateNew, setEntryDateNew] = useState(
    entryDate == null
      ? new Date(Date.now())
      : typeof entryDate == "object"
        ? entryDate
        : new Date(entryDate)
    //  entryDate
  );

  const [holidayOperationNew, setHolidayOperationNew] = useState(
    holidayOperation == null ? "" : holidayOperation
  );
  const [imagesNew, setImagesNew] = useState(() => parseImageList(images).join(","));
  const [pdfsNew, setPdfsNew] = useState(() => parseFileList(pdfs));

  useEffect(() => {
    setImagesNew(parseImageList(images).join(","));
    setSelectedFile("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [_id, images]);

  useEffect(() => {
    setPdfsNew(parseFileList(pdfs));
    setSelectedPdfFiles([]);
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  }, [_id, pdfs]);
  const [lineNew, setLineNew] = useState(line == null ? "" : line);
  const [mNew, setMNew] = useState(Array.isArray(m) && m.length ? m : [9999]);
  const [methodWssNoNew, setMethodWssNoNew] = useState(
    methodWssNo == null ? "" : methodWssNo
  );
  const [modelNew, setModelNew] = useState(model == null ? "" : model);
  const [pSNew, setPSNew] = useState(pS == null ? "" : pS);
  const [prepManHrNew, setPrepManHrNew] = useState(
    prepManHr == null ? "" : prepManHr
  );
  const [processNoNew, setProcessNoNew] = useState(
    processNo == null ? "" : processNo
  );
  const [qualityOnePointNew, setQualityOnePointNew] = useState(
    qualityOnePoint == null ? "" : qualityOnePoint
  );
  const [rSNew, setRSNew] = useState(rS == null ? "" : rS);
  const [reasonNew, setReasonNew] = useState(reason == null ? "" : reason);
  const [remarkNew, setRemarkNew] = useState(remark == null ? "" : remark);
  const [safetyOnePointNew, setSafetyOnePointNew] = useState(
    safetyOnePoint == null ? "" : safetyOnePoint
  );
  const [toolNew, setToolNew] = useState(tool == null ? "" : tool);
  const [wNew, setWNew] = useState(Array.isArray(w) && w.length ? w : [9999]);
  const [wHrNew, setWHrNew] = useState(wHr == null ? "" : wHr);
  const [workDetailNew, setWorkDetailNew] = useState(
    workDetail == null ? "" : workDetail
  );
  const [workManpowerNew, setWorkManpowerNew] = useState(
    workManpower == null ? "" : workManpower
  );
  const [workOnePointNew, setWorkOnePointNew] = useState(
    workOnePoint == null ? "" : workOnePoint
  );
  const [workTimeNew, setWorkTimeNew] = useState(
    workTime == null ? "" : workTime
  );
  const [yNew, setYNew] = useState(Array.isArray(y) && y.length ? y : [9999]);

  useEffect(() => {
    setActionNew(action == null ? "" : action);
    setCardNoNew(cardNo == null ? "" : cardNo);
    setGroupNew(group == null ? "" : group);
    setVerifTL(Boolean(tlVerify === true || String(tlVerify) === "true"));
    setVerifGL(Boolean(glVerify === true || String(glVerify) === "true"));
    setVerifAM(Boolean(amVerify === true || String(amVerify) === "true"));
    setTlPic1New(extractUserId(tlPic1));
    setTlPic2New(extractUserId(tlPic2));
    setGlPic1New(extractUserId(glPic1));
    setGlPic2New(extractUserId(glPic2));
    setCategoryCtrlNew(categoryCtrl == null ? "" : categoryCtrl);
    setCommonItemNew(commonItem == null ? "" : commonItem);
    setCriterionNew(criterion == null ? "" : criterion);
    setCycleNew(cycle == null ? "" : cycle);
    setDNew(Array.isArray(d) && d.length ? d : [9999]);
    setEntryDateNew(
      entryDate == null
        ? new Date(Date.now())
        : typeof entryDate === "object"
        ? entryDate
        : new Date(entryDate)
    );
    setHolidayOperationNew(holidayOperation == null ? "" : holidayOperation);
    setLineNew(line == null ? "" : line);
    setMNew(Array.isArray(m) && m.length ? m : [9999]);
    setMethodWssNoNew(methodWssNo == null ? "" : methodWssNo);
    setModelNew(model == null ? "" : model);
    setPSNew(pS == null ? "" : pS);
    setPrepManHrNew(prepManHr == null ? "" : prepManHr);
    setProcessNoNew(processNo == null ? "" : processNo);
    setQualityOnePointNew(qualityOnePoint == null ? "" : qualityOnePoint);
    setRSNew(rS == null ? "" : rS);
    setReasonNew(reason == null ? "" : reason);
    setRemarkNew(remark == null ? "" : remark);
    setSafetyOnePointNew(safetyOnePoint == null ? "" : safetyOnePoint);
    setToolNew(tool == null ? "" : tool);
    setWNew(Array.isArray(w) && w.length ? w : [9999]);
    setWHrNew(wHr == null ? "" : wHr);
    setWorkDetailNew(workDetail == null ? "" : workDetail);
    setWorkManpowerNew(workManpower == null ? "" : workManpower);
    setWorkOnePointNew(workOnePoint == null ? "" : workOnePoint);
    setWorkTimeNew(workTime == null ? "" : workTime);
    setYNew(Array.isArray(y) && y.length ? y : [9999]);
    setLabelUnits(
      Array.isArray(m_spec) && m_spec.length
        ? m_spec
        : [{ m_lable: "", m_unit: "", m_criteria: "" }]
    );
  }, [_id, list]);

  const optionsPS = isUtilityOrFacility
    ? [
        { value: "P", label: "Inhouse" },
        { value: "S", label: "Vendor" },
      ]
    : [
        { value: "P", label: "Maintenance Dept" },
        { value: "S", label: "Production Dept" },
      ];
  const optionsRS = [
    { value: "R", label: "Running Check" },
    { value: "S", label: "Stop Check" },
  ];

  const optionsYear = [
    { value: 9999, label: "Every Year" },
    { value: 2022, label: "2022" },
    { value: 2023, label: "2023" },
    { value: 2024, label: "2024" },
    { value: 2025, label: "2025" },
    { value: 2026, label: "2026" },
    { value: 2027, label: "2027" },
    { value: 2028, label: "2028" },
    { value: 2029, label: "2029" },
    { value: 2030, label: "2030" },
    { value: 2031, label: "2031" },
    { value: 2032, label: "2032" },
    { value: 2033, label: "2033" },
    { value: 2034, label: "2034" },
    { value: 2035, label: "2035" },
  ];
  const optionsMonth = [
    { value: 9999, label: "Every Month" },
    { value: 1, label: "Jan" },
    { value: 2, label: "Feb" },
    { value: 3, label: "Mar" },
    { value: 4, label: "Apr" },
    { value: 5, label: "May" },
    { value: 6, label: "Jun" },
    { value: 7, label: "Jul" },
    { value: 8, label: "Aug" },
    { value: 9, label: "Sep" },
    { value: 10, label: "Oct" },
    { value: 11, label: "Nov" },
    { value: 12, label: "Dec" },
  ];
  const optionsWeek = [
    { value: 9999, label: "Every Week" },
    { value: 1, label: "Week 1" },
    { value: 2, label: "Week 2" },
    { value: 3, label: "Week 3" },
    { value: 4, label: "Week 4" },
    { value: 5, label: "Week 5" },
  ];

  const optionsDay = [
    { value: 9999, label: "Every Day" },
    { value: 1, label: "Mon" },
    { value: 2, label: "Tue" },
    { value: 3, label: "Wed" },
    { value: 4, label: "Thu" },
    { value: 5, label: "Fri" },
    { value: 6, label: "Sat" },
    { value: 7, label: "Sun" },
  ];
  const optionsGroup = [

    { value: "white", label: "White Group" },
    { value: "yellow", label: "Yellow Group" },
  ];



  const uploadImage = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.warning("Please select an image file (.png or .jpg) first");
      return;
    }
    const fileName = String(selectedFile.name || "");
    if (!/\.(png|jpe?g)$/i.test(fileName)) {
      toast.error(
        "Failed to upload Image, choose correct Image file with file extension .png/.jpg"
      );
      return;
    }

    const formData = new FormData();
    if (_id) {
      formData.append("_id", _id);
    }
    formData.append("image", selectedFile);

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadImage`,
        formData
      )
      .then((result) => {
        const uploadedFilename = result?.data?.file?.filename;
        if (uploadedFilename) {
          if (typeof setImage === "function") setImage(uploadedFilename);
          setImagesNew(uploadedFilename);
        }
        if (result?.data?.success) {
          toast.success(
            `Image uploaded successfully, Name of file ${uploadedFilename}`
          );
        }
      })
      .catch((err) => {
        const errMsg =
          err?.response?.data?.message ||
          "Failed to upload Image, choose correct Image file with file extension .png/.jpg";
        toast.error(errMsg);
      });
  };

  const activeUploadedImage = parseImageList(imagesNew)[0] || "";

  const removeImage = (e) => {
    e.preventDefault();
    if (!activeUploadedImage && !selectedFile) {
      toast.info("No photo uploaded or selected to remove");
      return;
    }

    if (!activeUploadedImage) {
      setSelectedFile("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.info("Selected image cleared");
      return;
    }

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/removeImage`,
        { _id, filename: activeUploadedImage }
      )
      .then((result) => {
        setImagesNew("");
        setSelectedFile("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (typeof setImage === "function") setImage(null);
        toast.success(result?.data?.message || "Image removed successfully");
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to remove image");
      });
  };

  const uploadPdfs = (e) => {
    e.preventDefault();
    if (!selectedPdfFiles.length) {
      toast.warning("Please select one or more .pdf files first");
      return;
    }
    const formData = new FormData();
    if (_id) {
      formData.append("_id", _id);
    }
    selectedPdfFiles.forEach((file) => formData.append("pdfs", file));
    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadPdf`,
        formData
      )
      .then((result) => {
        const nextPdfs = Array.isArray(result?.data?.pdfs)
          ? result.data.pdfs
          : Array.from(new Set([...pdfsNew, ...(result?.data?.filenames || [])]));
        setPdfsNew(nextPdfs);
        if (typeof setPdfs === "function") setPdfs(nextPdfs);
        setSelectedPdfFiles([]);
        if (pdfInputRef.current) pdfInputRef.current.value = "";
        toast.success(`${(result?.data?.filenames || []).length || 1} PDF(s) uploaded successfully`);
      })
      .catch((err) => {
        toast.error(
          err?.response?.data?.message || "Failed to upload PDF(s). Max 10 MB per .pdf file."
        );
      });
  };

  const removePdf = (filename) => {
    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/removePdf`,
        { _id, filename }
      )
      .then((result) => {
        const nextPdfs = Array.isArray(result?.data?.pdfs)
          ? result.data.pdfs
          : pdfsNew.filter((name) => name !== filename);
        setPdfsNew(nextPdfs);
        if (typeof setPdfs === "function") setPdfs(nextPdfs);
        toast.success(result?.data?.message || "PDF removed successfully");
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to remove PDF");
      });
  };

  const saveData = (e) => {
    console.log(labelUnits)
    if (cycleNew) {
      e.preventDefault();
      const formData = new FormData();

      let labelUnitss = labelUnits.filter((item) =>
        Boolean(item && (item.m_lable || item.m_label || item.m_unit || item.m_criteria))
      );
      // formData.append("image", selectedFile);

      formData.append("images", imagesNew);
      formData.append("pdfs", pdfsNew.join(","));
      //// formData.append("createdAt" ,createdAtNew);

      formData.append("action", actionNew);
      formData.append("cardNo", cardNoNew);
      formData.append("criterion", criterionNew);
      formData.append("cycle", cycleNew);
      formData.append("d", dNew);
      formData.append("line", lineNew);
      formData.append("model", modelNew);
      formData.append("processNo", processNoNew);
      formData.append("tool", toolNew);
      formData.append("workDetail", workDetailNew);
      formData.append("workOnePoint", workOnePointNew);
      formData.append("categoryCtrl", categoryCtrlNew);
      formData.append("commonItem", commonItemNew);
      formData.append("entryDate", entryDateNew);
      formData.append("holidayOperation", holidayOperationNew);
      formData.append("m", mNew);
      formData.append("methodWssNo", methodWssNoNew);
      formData.append("pS", pSNew);
      formData.append("prepManHr", prepManHrNew);
      formData.append("qualityOnePoint", qualityOnePointNew);
      formData.append("rS", rSNew);
      formData.append("reason", reasonNew);
      formData.append("remark", remarkNew);
      formData.append("safetyOnePoint", safetyOnePointNew);
      formData.append("w", wNew);
      formData.append("wHr", wHrNew);
      formData.append("workManpower", workManpowerNew);
      formData.append("workTime", workTimeNew);
      formData.append("y", yNew);
      formData.append("_id", _id);
      formData.append("group", groupNew);
      formData.append("m_spec", JSON.stringify(labelUnitss));
      formData.append("tlVerify", tlVerifys);
      formData.append("glVerify", glVerifys);
      formData.append("amVerify", amVerifys);
      const isTlReqSubmit = tlVerifys === true || String(tlVerifys) === "true";
      const isGlReqSubmit = glVerifys === true || String(glVerifys) === "true";
      formData.append("tlPic1", isTlReqSubmit ? tlPic1New : "");
      if (isTlPic1User) {
        formData.append("tlPic2", isTlReqSubmit && tlPic1New ? tlPic2New : "");
      }
      formData.append("glPic1", isGlReqSubmit ? glPic1New : "");
      if (isGlPic1User) {
        formData.append("glPic2", isGlReqSubmit && glPic1New ? glPic2New : "");
      }

      axios
        .post(
          `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/saveData`,
          formData,
          authToken
            ? { headers: { Authorization: `Bearer ${authToken}` } }
            : undefined
        )
        .then((result) => {
          toast.success(`Data uploaded successfully`);
          if (typeof onSaved === "function") {
            onSaved(result?.data);
          }
        })
        .catch((err) => {
          toast.error(err?.response?.data?.message || `failed to upload data, ${err.message}`);
        });
    } else {
      toast.error("Add all required fields")
    }

  };

  return (
    <div className="mx-3  ">
      <hr />

      <div className="d-flex flex-wrap align-items-center gap-2">
        <button type="button" className="btn btn-outline-primary " onClick={uploadImage}>
          Save Image
        </button>
        <div className="imgTagCol mx-1">Image :</div>
        <div className="secondCol">
          <div className="form-group">
            <input
              ref={fileInputRef}
              type="file"
              id="uploadImage"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              className="form-control"
              onChange={selectedFileHandler}
            />
          </div>
        </div>
        {(activeUploadedImage || selectedFile) && (
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={removeImage}
            title={
              activeUploadedImage
                ? `Remove uploaded photo (${activeUploadedImage})`
                : "Clear selected file"
            }
          >
            <i className="bi bi-trash me-1"></i>
            {activeUploadedImage ? "Remove Photo" : "Clear File"}
          </button>
        )}
        {activeUploadedImage && (
          <span className="badge bg-light text-success border px-2 py-1">
            <i className="bi bi-check-circle-fill me-1"></i> Uploaded: {activeUploadedImage}
          </span>
        )}
      </div>

      <div className="mt-2 pt-2 border-top">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={uploadPdfs}
            disabled={selectedPdfFiles.length === 0}
          >
            <i className="bi bi-file-earmark-pdf-fill me-1"></i> Save PDF(s)
          </button>
          <div className="imgTagCol mx-1">PDFs :</div>
          <div className="secondCol">
            <input
              ref={pdfInputRef}
              type="file"
              id="uploadPdf"
              accept=".pdf,application/pdf"
              multiple
              className="form-control"
              onChange={selectedPdfHandler}
            />
          </div>
          <span className="text-muted small">Multiple .pdf files, max 10 MB each</span>
        </div>
        {selectedPdfFiles.length > 0 && (
          <div className="text-muted small mt-1">
            Selected: {selectedPdfFiles.map((f) => f.name).join(", ")}
          </div>
        )}
        <PdfAttachmentList
          pdfs={pdfsNew}
          folder="pdfs"
          title="Attached PDFs"
          onRemove={removePdf}
        />
      </div>

      <hr />
      <div className="d-flex ">
        <button className="btn btn-outline-primary" onClick={saveData}>
          Save Data
        </button>
        <h6 className="d-inline">
          {" "}
          <span className="text-danger mx-3"> * </span>Mandatory Fields
        </h6>
      </div>

      <ol
        className="d-flex flex-wrap justify-content-around overflow-auto "
        style={{ height: "40vh", paddingBottom: "10%" }}
      >
        {/* <FlavorForm /> */}

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtility ? "Plant" : isFacility ? "Area" : "Line"}
              <span className="text-danger">* </span>:
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={
                  lineNew && !optionsLine.some((o) => o.value === lineNew)
                    ? [{ value: lineNew, label: isUtilityOrFacility ? lineNew : `${lineNew} line` }, ...optionsLine]
                    : optionsLine
                }
                value={lineNew}
                placeholder={isUtility ? "Select Plant..." : isFacility ? "Select Area..." : "Select Line..."}
                clearLabel="Clear selection"
                clearable={level >= 40}
                onChange={(val) => setLineNew(val)}
                isDisabled={level >= 40 ? false : true}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtility ? "Equipment" : isFacility ? "Sub Area" : (pS === "S" ? "Station / Line" : "OP no.")}
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                list="equipmentSuggestionsModify"
                value={processNoNew}
                onChange={(e) => setProcessNoNew(e.target.value)}
                onClear={() => setProcessNoNew("")}
                disabled={level >= 40 ? false : true}
                required
              />
              {masterMap?.[lineNew] && (
                <datalist id="equipmentSuggestionsModify">
                  {masterMap[lineNew].map((eq) => (
                    <option key={eq} value={eq} />
                  ))}
                </datalist>
              )}
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtilityOrFacility ? "Activity / Work Detail " : (pS === "S" ? "Inspection Item " : "Work Detail ")}
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={workDetailNew}
                onChange={(e) => setWorkDetailNew(e.target.value)}
                onClear={() => setWorkDetailNew("")}
                required
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Action {isUtilityOrFacility && <span className="text-danger">* </span>} :
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={actionNew}
                onChange={(e) => setActionNew(e.target.value)}
                onClear={() => setActionNew("")}
                placeholder="e.g. Inspect / Clean / Tighten, Inspect / Service"
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Criterion {isUtilityOrFacility && <span className="text-danger">* </span>} :
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={criterionNew}
                onChange={(e) => setCriterionNew(e.target.value)}
                onClear={() => setCriterionNew("")}
                placeholder="e.g. No loose connection, overheating or dust / No leakage"
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Inspection Method :" : "Tools :"}
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={toolNew}
                onChange={(e) => setToolNew(e.target.value)}
                onClear={() => setToolNew("")}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Running/Stop Check<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsRS}
                value={rSNew}
                placeholder="Select Check Mode..."
                searchable={false}
                clearLabel="Clear selection"
                onChange={(val) => setRSNew(val)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Department
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsPS}
                value={pSNew}
                placeholder="Select Department..."
                searchable={false}
                clearLabel="Clear selection"
                clearable={level >= 40}
                isDisabled={level >= 40 ? false : true}
                onChange={(val) => setPSNew(val)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">Cycle :<span className="text-danger">* </span></div>

            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={cycleNew}
                onChange={(e) => setCycleNew(e.target.value)}
                onClear={() => setCycleNew("")}
                required
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Time :" : "Total Manhours :"}
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={workTimeNew}
                onChange={(e) => setWorkTimeNew(e.target.value)}
                onClear={() => setWorkTimeNew("")}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Group
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsGroup}
                value={groupNew === "undefined" ? "" : groupNew}
                placeholder="Select Group..."
                clearLabel="Remove group"
                clearable={level >= 40}
                onChange={(val) => setGroupNew(val)}
                isDisabled={level >= 40 ? false : true}
              />
            </div>

          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Day<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsDay}
                isMulti={true}
                value={dNew}
                placeholder="Select Day..."
                clearLabel="Clear all days"
                onChange={(next) => setDNew(normalizeFreqValues(dNew, next))}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Week<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsWeek}
                isMulti={true}
                value={wNew}
                placeholder="Select Week..."
                clearLabel="Clear all weeks"
                onChange={(next) => setWNew(normalizeFreqValues(wNew, next))}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Month<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsMonth}
                isMulti={true}
                value={mNew}
                placeholder="Select Month..."
                clearLabel="Clear all months"
                onChange={(next) => setMNew(normalizeFreqValues(mNew, next))}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Year<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={optionsYear}
                isMulti={true}
                value={yNew}
                placeholder="Select Year..."
                clearLabel="Clear all years"
                onChange={(next) => setYNew(normalizeFreqValues(yNew, next, true))}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">Images :</div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={imagesNew}
                onChange={(e) => setImagesNew(e.target.value)}
                onClear={() => setImagesNew("")}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">{isUtility ? "Make :" : isFacility ? "Equipment / Asset :" : "Model :"}</div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={modelNew}
                onChange={(e) => setModelNew(e.target.value)}
                onClear={() => setModelNew("")}
                placeholder={isUtility ? "e.g. Kirloskar, ABB" : isFacility ? "e.g. post and pump" : "e.g. TNGA"}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">Entry Date :</div>
            <div className=" secondCol  ">
              <DatePicker
                value={entryDateNew}
                onChange={setEntryDateNew}
                dateFormat="dd/MM/yyyy"
                className="form-control"
                clearIcon={<i className="bi bi-x-lg" style={{ fontSize: "0.75rem" }}></i>}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Matrix Card No. :" : "Control No :"}
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={cardNoNew}
                onChange={(e) => setCardNoNew(e.target.value)}
                onClear={() => setCardNoNew("")}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              {pS === "S" ? "Ledger No." : "WSS No."}
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={methodWssNoNew}
                onChange={(e) => setMethodWssNoNew(e.target.value)}
                onClear={() => setMethodWssNoNew("")}
              />
            </div>
          </div>
        </li>
        {/* Either "area to inspect" or "work Man power" will be displayed in the front end */}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtilityOrFacility ? "Work Manpower (No. of members)" : (pS === "S" ? "Area to inspect" : "No. of members")}
            </div>
            <div className="secondCol">
              <ClearableInput
                className="form-control"
                value={workManpowerNew}
                onChange={(e) => setWorkManpowerNew(e.target.value)}
                onClear={() => setWorkManpowerNew("")}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              TL Approval required
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={[
                  { value: "false", label: "Not Required" },
                  { value: "true", label: "Required" },
                ]}
                value={String(tlVerifys === true || String(tlVerifys) === "true")}
                searchable={false}
                clearLabel="Clear (Set Not Required)"
                onChange={(val) => {
                  const enabled = val === "true";
                  setVerifTL(enabled);
                  if (!enabled) {
                    setTlPic1New("");
                    setTlPic2New("");
                  }
                }}
              />
            </div>
          </div>
        </li>
        {(tlVerifys === true || String(tlVerifys) === "true") && (
          <li>
            <div className="d-flex">
              <div className="firstCol">TL Name (PIC 1)</div>
              <div className="secondCol">
                <ShadcnSelect
                  options={tlApprovers.map((u) => ({ value: String(u._id), label: u.name }))}
                  value={tlPic1New}
                  placeholder="All TLs (Unassigned)"
                  clearLabel="Remove PIC 1 (All TLs)"
                  onChange={(val) => {
                    const next = val ? String(val) : "";
                    setTlPic1New(next);
                    if (tlPic2New && next === String(tlPic2New)) {
                      setTlPic2New("");
                    }
                    if (!next && isTlPic1User) {
                      setTlPic2New("");
                    }
                  }}
                />
              </div>
            </div>
          </li>
        )}
        {(tlVerifys === true || String(tlVerifys) === "true") && isTlPic1User && (
          <li>
            <div className="d-flex">
              <div className="firstCol">TL PIC 2 (Delegate to verify)</div>
              <div className="secondCol">
                <ShadcnSelect
                  options={tlApprovers
                    .filter((u) => String(u._id) !== String(auth.user?._id))
                    .map((u) => ({ value: String(u._id), label: u.name }))}
                  value={tlPic2New}
                  placeholder="None (I will verify)"
                  clearLabel="Remove PIC 2 (I will verify)"
                  onChange={(val) => setTlPic2New(val ? String(val) : "")}
                />
              </div>
            </div>
          </li>
        )}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              GL Approval required
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={[
                  { value: "false", label: "Not Required" },
                  { value: "true", label: "Required" },
                ]}
                value={String(glVerifys === true || String(glVerifys) === "true")}
                searchable={false}
                clearLabel="Clear (Set Not Required)"
                onChange={(val) => {
                  const enabled = val === "true";
                  setVerifGL(enabled);
                  if (!enabled) {
                    setGlPic1New("");
                    setGlPic2New("");
                  }
                }}
              />
            </div>
          </div>
        </li>
        {(glVerifys === true || String(glVerifys) === "true") && (
          <li>
            <div className="d-flex">
              <div className="firstCol">GL Name (PIC 1)</div>
              <div className="secondCol">
                <ShadcnSelect
                  options={glApprovers.map((u) => ({ value: String(u._id), label: u.name }))}
                  value={glPic1New}
                  placeholder="All GLs (Unassigned)"
                  clearLabel="Remove PIC 1 (All GLs)"
                  onChange={(val) => {
                    const next = val ? String(val) : "";
                    setGlPic1New(next);
                    if (glPic2New && next === String(glPic2New)) {
                      setGlPic2New("");
                    }
                    if (!next && isGlPic1User) {
                      setGlPic2New("");
                    }
                  }}
                />
              </div>
            </div>
          </li>
        )}
        {(glVerifys === true || String(glVerifys) === "true") && isGlPic1User && (
          <li>
            <div className="d-flex">
              <div className="firstCol">GL PIC 2 (Delegate to verify)</div>
              <div className="secondCol">
                <ShadcnSelect
                  options={glApprovers
                    .filter((u) => String(u._id) !== String(auth.user?._id))
                    .map((u) => ({ value: String(u._id), label: u.name }))}
                  value={glPic2New}
                  placeholder="None (I will verify)"
                  clearLabel="Remove PIC 2 (I will verify)"
                  onChange={(val) => setGlPic2New(val ? String(val) : "")}
                />
              </div>
            </div>
          </li>
        )}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              AM Approval required
            </div>
            <div className="secondCol">
              <ShadcnSelect
                options={[
                  { value: "false", label: "Not Required" },
                  { value: "true", label: "Required" },
                ]}
                value={String(amVerifys === true || String(amVerifys) === "true")}
                searchable={false}
                clearLabel="Clear (Set Not Required)"
                onChange={(val) => setVerifAM(val === "true")}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              Measurement:
              {/* <span className="text-danger">* </span>: */}
            </div>
            <div className="secondCol">
              {labelUnits?.map((item, index) => (
                <Row key={index} className="mb-3">
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Label"
                      value={item.m_lable}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_lable", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Unit"
                      value={item.m_unit}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_unit", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Standard Value"
                      value={item.m_criteria}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_criteria", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={2}>
                    <Button variant="danger" onClick={() => handleRemoveLabelUnit(index)}>
                      Remove
                    </Button>
                  </Col>
                </Row>
              ))}
              <Button variant="primary" onClick={handleAddLabelUnit}>
                + Add Label and Unit
              </Button>
            </div>
          </div>
        </li>

        {/* Extended items: always displayed for Utility and Facility */}
        {(!isUtilityOrFacility && pS === "S") ? null : (
          <>
            <li>
              <div className="d-flex">
                <div className="firstCol">Holiday Operation :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={holidayOperationNew}
                    onChange={(e) => setHolidayOperationNew(e.target.value)}
                    onClear={() => setHolidayOperationNew("")}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Category Control :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={categoryCtrlNew}
                    onChange={(e) => setCategoryCtrlNew(e.target.value)}
                    onClear={() => setCategoryCtrlNew("")}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Prep ManHr :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={prepManHrNew}
                    onChange={(e) => setPrepManHrNew(e.target.value)}
                    onClear={() => setPrepManHrNew("")}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Common Item:</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={commonItemNew}
                    onChange={(e) => setCommonItemNew(e.target.value)}
                    onClear={() => setCommonItemNew("")}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Reason :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={reasonNew}
                    onChange={(e) => setReasonNew(e.target.value)}
                    onClear={() => setReasonNew("")}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Quality One Point :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={qualityOnePointNew}
                    onChange={(e) => setQualityOnePointNew(e.target.value)}
                    onClear={() => setQualityOnePointNew("")}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Safety One Point:</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={safetyOnePointNew}
                    onChange={(e) => setSafetyOnePointNew(e.target.value)}
                    onClear={() => setSafetyOnePointNew("")}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">w Hr :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={wHrNew}
                    onChange={(e) => setWHrNew(e.target.value)}
                    onClear={() => setWHrNew("")}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Work One Point :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={workOnePointNew}
                    onChange={(e) => setWorkOnePointNew(e.target.value)}
                    onClear={() => setWorkOnePointNew("")}
                  />
                </div>
              </div>
            </li>



            <li>
              <div className="d-flex">
                <div className="firstCol">Remark :</div>
                <div className="secondCol">
                  <ClearableInput
                    className="form-control"
                    value={remarkNew}
                    onChange={(e) => setRemarkNew(e.target.value)}
                    onClear={() => setRemarkNew("")}
                  />
                </div>
              </div>
            </li>
          </>
        )}
      </ol>
    </div>
  );
}

export default SmileCardDetails;
